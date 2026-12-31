import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { classify, policyAllows } from '../lib/rights-lib.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const policy = 'allow-nc';

export function parseCsv(input) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i], next = input[i + 1];
    if (quoted) {
      if (ch === '"' && next === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (ch !== '\r') field += ch;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows;
}

export function csvEscape(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

export function parseVersionMetadata(body) {
  const result = {};
  for (const key of [
    'license', 'versionTitle', 'versionSource', 'language',
    'actualLanguage', 'isPrimary', 'priority',
  ]) {
    const pattern = new RegExp('"' + key + '":\\s*("(?:[^"\\\\]|\\\\.)*"|true|false|[-0-9.]+)');
    const match = pattern.exec(body);
    if (!match) continue;
    try { result[key] = JSON.parse(match[1]); } catch {}
  }
  return result;
}

export function licenseDecision(license) {
  const licenseClass = classify(license);
  return { licenseClass, allowed: policyAllows(licenseClass, policy) };
}

export function normalizeTitle(value) {
  return String(value ?? '').normalize('NFKD').toLowerCase()
    .replace(/[\u0591-\u05c7]/g, '')
    .replace(/[^a-z0-9\u05d0-\u05ea]+/g, '');
}

function clean(value, limit = 500) {
  return String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit);
}

export function selectVersionEntries(entries, title, hebrewOnly = false) {
  return entries.filter(entry=>entry.title===title && entry.json_url &&
    (hebrewOnly?entry.language==='Hebrew':['Hebrew','English'].includes(entry.language)) &&
    (!hebrewOnly || entry.versionTitle!=='merged') &&
    !/\[[a-z]{2,3}\]\s*$/i.test(entry.versionTitle || ''));
}
function outputDirectory(args) {
  const inline = args.find((x) => x.startsWith('--out-dir='));
  const index = args.indexOf('--out-dir');
  const value = inline ? inline.slice('--out-dir='.length) : index >= 0 ? args[index + 1] : null;
  return value ? path.resolve(value) : path.join(root, 'docs/library-expansion');
}

async function getJson(url) {
  const response = await fetch(url, {
    headers: { accept: 'application/vnd.github+json', 'user-agent': 'Iyun-Library-Audit' },
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) throw new Error('GET ' + url + ' failed: HTTP ' + response.status);
  return response.json();
}

async function fetchVersionMetadata(url) {
  let lastError = '';
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { range: 'bytes=0-6000' },
        signal: AbortSignal.timeout(30000),
      });
      if (response.status === 404) return { metadata: {}, error: 'version JSON returned 404' };
      if (!response.ok && response.status !== 206) throw new Error('HTTP ' + response.status);
      // Bound bytes even when a server ignores the Range header.
      const reader=response.body.getReader();
      const decoder=new TextDecoder();
      let body='',remaining=6001;
      try {
        while(remaining>0) {
          const {done,value}=await reader.read();
          if(done) break;
          const chunk=value.subarray(0,remaining);
          body+=decoder.decode(chunk,{stream:true});
          remaining-=chunk.length;
        }
        body+=decoder.decode();
      } finally { await reader.cancel(); }
      return { metadata: parseVersionMetadata(body), error: '' };
    } catch (error) {
      lastError = String(error?.message || error);
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 1000 * (2 ** attempt)));
    }
  }
  return { metadata: {}, error: lastError };
}

async function main() {
  const args = process.argv.slice(2);
  const targetArg=args.find(x=>x.startsWith('--targets='));
  const hebrewOnly=args.includes('--hebrew-only');
  const priorityPath=targetArg?path.resolve(targetArg.slice('--targets='.length)):path.join(root,'docs/library-expansion/SEFARIA-PRIORITY-BATCH-01.csv');
  const raw = parseCsv(fs.readFileSync(priorityPath, 'utf8'));
  const headers = raw.shift() || [];
  const index = Object.fromEntries(headers.map((x, i) => [x, i]));
  const targets = raw.filter((r) => r[index.title]).map((r) => ({
    title: r[index.title],
    order: r[index.batch_order],
    workstream: r[index.workstream],
  }));

  if(targets.length>100 || !targets.length || new Set(targets.map(t=>t.title)).size!==targets.length)
    throw new Error('Expected 1–100 distinct exact target titles');
  const sourceLock = JSON.parse(fs.readFileSync(path.join(root, 'scripts/research/source-locks.json'), 'utf8')).sefariaBooksIndex;
  const indexUrl = 'https://raw.githubusercontent.com/Sefaria/Sefaria-Export/' + sourceLock.commit + '/' + sourceLock.file;
  const indexResponse = await fetch(indexUrl, { signal: AbortSignal.timeout(180000) });
  if (!indexResponse.ok) throw new Error('Sefaria live books.json download failed: HTTP ' + indexResponse.status);
  const sourceText = await indexResponse.text();
  const sourceHash = createHash('sha256').update(sourceText).digest('hex');
  const sourceIndex = JSON.parse(sourceText);
  if (!Array.isArray(sourceIndex.books)) throw new Error('Sefaria books.json has no books array');

  const byTitle = new Map();
  for (const entry of sourceIndex.books) {
    const key = entry.title;
    if (!key) continue;
    if (!byTitle.has(key)) byTitle.set(key, []);
    byTitle.get(key).push(entry);
  }

  const work = [];
  for (const target of targets) {
    const entries = byTitle.get(target.title) || [];
    const relevant = selectVersionEntries(entries,target.title,hebrewOnly);
    for (const entry of relevant) work.push({ ...target, entry });
  }

  const uniqueUrls = [...new Map(work.map((x) => [x.entry.json_url, x])).values()];
  const metadataByUrl = new Map();
  let cursor = 0;
  async function worker() {
    while (true) {
      const i = cursor++;
      if (i >= uniqueUrls.length) return;
      const item = uniqueUrls[i];
      const result = await fetchVersionMetadata(item.entry.json_url);
      metadataByUrl.set(item.entry.json_url, result);
      // GCS range requests are light, but a small pause keeps the audit polite and repeatable.
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, uniqueUrls.length) }, () => worker()));

  const columns = [
    'batch_order', 'title', 'workstream', 'language', 'version_title',
    'license', 'license_class', 'allowed_by_allow_nc', 'version_source',
    'actual_language', 'is_primary', 'priority', 'metadata_status', 'json_url',
  ];
  const lines = [columns.join(',')];
  const counts = {
    titles_checked: targets.length,
    titles_with_versions: 0,
    titles_with_errors: 0,
    versions: 0,
    open: 0,
    nc: 0,
    unknown_or_restricted: 0,
    unique_version_json_files: uniqueUrls.length,
  };
  const titlesWithErrors=new Set();
  for (const target of targets) {
    const entries = byTitle.get(target.title) || [];
    const relevant = selectVersionEntries(entries,target.title,hebrewOnly);
    if (relevant.length) counts.titles_with_versions++;
    if (!relevant.length) {
      lines.push([
        target.order, target.title, target.workstream, '', '', '', 'unknown', 'false',
        '', '', '', '', 'no Hebrew/English versions in export index', '',
      ].map(csvEscape).join(','));
      continue;
    }
    for (const entry of relevant) {
      const result = metadataByUrl.get(entry.json_url) || { metadata: {}, error: 'metadata not fetched' };
      const meta = result.metadata || {};
      const license = String(meta.license || '').trim();
      const consistent = meta.versionTitle===entry.versionTitle &&
        meta.language===(entry.language==='Hebrew'?'he':'en') &&
        (!hebrewOnly || meta.actualLanguage==='he');
      const decision = licenseDecision(consistent?license:'');
      const status = result.error || (consistent?'ok':'metadata identity or language mismatch');
      counts.versions++;
      if (status!=='ok') titlesWithErrors.add(target.title);
      if (decision.licenseClass === 'open') counts.open++;
      else if (decision.licenseClass === 'nc') counts.nc++;
      else counts.unknown_or_restricted++;
      lines.push([
        target.order, target.title, target.workstream,
        meta.language || entry.language,
        meta.versionTitle || entry.versionTitle,
        license, decision.licenseClass, String(decision.allowed),
        meta.versionSource || '', meta.actualLanguage || '',
        String(meta.isPrimary ?? ''), meta.priority ?? '',
        status, entry.json_url,
      ].map(csvEscape).join(','));
    }
  }

  counts.titles_with_errors=titlesWithErrors.size;
  const outDir = outputDirectory(args);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'SEFARIA-VERSION-RIGHTS-AUDIT.csv'), lines.join('\n') + '\n');
  fs.writeFileSync(path.join(outDir, 'SEFARIA-VERSION-RIGHTS-SUMMARY.json'), JSON.stringify({
    generated_at: new Date().toISOString(),
    source: 'Sefaria-Export books.json + exact version JSON headers (Range bytes=0-6000)',
    source_url: indexUrl,
    source_sha256: sourceHash,
    source_generated_at: sourceIndex.generated_at || '',
    policy,
    targets_sha256:createHash('sha256').update(fs.readFileSync(priorityPath)).digest('hex'),
    hebrew_only:hebrewOnly,
    note: 'This reads the exact version metadata used by Iyun build-texts. Unknown/restricted licenses are not approved. The audit does not inspect full text completeness, canonical identity, or translation alignment.',
    counts,
  }, null, 2) + '\n');
  console.log(JSON.stringify(counts, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error); process.exitCode = 1; });
}
