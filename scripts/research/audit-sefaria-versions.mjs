import fs from 'node:fs';
import path from 'node:path';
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

export function licenseDecision(license) {
  const licenseClass = classify(license);
  return { licenseClass, allowed: policyAllows(licenseClass, policy) };
}

function clean(value, limit = 500) {
  return String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit);
}

function outputDirectory(args) {
  const inline = args.find((x) => x.startsWith('--out-dir='));
  const index = args.indexOf('--out-dir');
  const value = inline ? inline.slice('--out-dir='.length) : index >= 0 ? args[index + 1] : null;
  return value ? path.resolve(value) : path.join(root, 'docs/library-expansion');
}

async function fetchVersions(title, apiKey) {
  const url = 'https://www.sefaria.org/api/texts/versions/' + encodeURIComponent(title);
  let lastError = '';
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const response = await fetch(url, {
        headers: {
          accept: 'application/json',
          ...(apiKey ? { 'x-api-key': apiKey } : {}),
        },
        signal: AbortSignal.timeout(30000),
      });
      const body = await response.text();
      if (!response.ok) throw new Error('HTTP ' + response.status + ': ' + body.slice(0, 200));
      const data = JSON.parse(body);
      if (Array.isArray(data)) return { url, versions: data, error: '' };
      if (Array.isArray(data?.versions)) return { url, versions: data.versions, error: '' };
      return { url, versions: [], error: 'API returned an unexpected response shape' };
    } catch (error) {
      lastError = String(error?.message || error);
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 500 * (2 ** attempt)));
    }
  }
  return { url, versions: [], error: lastError };
}

async function main() {
  const targetPath = path.join(root, 'docs/library-expansion/SEFARIA-PRIORITY-BATCH-01.csv');
  const raw = parseCsv(fs.readFileSync(targetPath, 'utf8'));
  const headers = raw.shift() || [];
  const index = Object.fromEntries(headers.map((x, i) => [x, i]));
  const targets = raw.filter((r) => r[index.title]).map((r) => ({
    title: r[index.title],
    order: r[index.batch_order],
    workstream: r[index.workstream],
  }));
  const apiKey = process.env.SEFARIA_API_KEY || '';
  const results = new Array(targets.length);
  let cursor = 0;
  async function worker() {
    while (true) {
      const i = cursor++;
      if (i >= targets.length) return;
      const target = targets[i];
      const result = await fetchVersions(target.title, apiKey);
      results[i] = { ...target, ...result };
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, targets.length) }, () => worker()));

  const columns = [
    'batch_order', 'title', 'workstream', 'language', 'version_title',
    'license', 'license_class', 'allowed_by_allow_nc', 'version_source',
    'digitized_by_sefaria', 'status', 'priority', 'version_notes_excerpt',
    'api_status', 'api_url',
  ];
  const lines = [columns.join(',')];
  const counts = { titles_checked: targets.length, titles_with_versions: 0, titles_with_errors: 0, versions: 0, open: 0, nc: 0, unknown_or_restricted: 0 };
  for (const result of results) {
    if (result.error) {
      counts.titles_with_errors++;
      lines.push([
        result.order, result.title, result.workstream, '', '', '', 'unknown', 'false',
        '', '', '', '', '', result.error, result.url,
      ].map(csvEscape).join(','));
      continue;
    }
    if (result.versions.length) counts.titles_with_versions++;
    if (!result.versions.length) {
      lines.push([
        result.order, result.title, result.workstream, '', '', '', 'unknown', 'false',
        '', '', '', '', '', 'no versions returned', result.url,
      ].map(csvEscape).join(','));
    }
    for (const version of result.versions) {
      const decision = licenseDecision(version.license);
      counts.versions++;
      if (decision.licenseClass === 'open') counts.open++;
      else if (decision.licenseClass === 'nc') counts.nc++;
      else counts.unknown_or_restricted++;
      lines.push([
        result.order, result.title, result.workstream, version.language,
        version.versionTitle, version.license, decision.licenseClass,
        String(decision.allowed), version.versionSource,
        String(version.digitizedBySefaria ?? ''), version.status,
        version.priority, clean(version.versionNotes), 'ok', result.url,
      ].map(csvEscape).join(','));
    }
  }

  const outDir = outputDirectory(process.argv.slice(2));
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'SEFARIA-VERSION-RIGHTS-AUDIT.csv'), lines.join('\n') + '\n');
  fs.writeFileSync(path.join(outDir, 'SEFARIA-VERSION-RIGHTS-SUMMARY.json'), JSON.stringify({
    generated_at: new Date().toISOString(),
    source: 'Sefaria GET /api/texts/versions/{index}',
    policy,
    note: 'Metadata-only audit. Unknown or restricted editions are not approved for import. This report does not inspect text completeness or prove that a version is suitable.',
    counts,
  }, null, 2) + '\n');
  console.log(JSON.stringify(counts));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error); process.exitCode = 1; });
}
