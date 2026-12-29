import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export function normalizeTitle(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0591-\u05c7]/g, '')
    .replace(/[^a-z0-9\u05d0-\u05ea]+/g, '');
}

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

function argValue(args, name) {
  const inline = args.find((x) => x.startsWith(name + '='));
  const index = args.indexOf(name);
  return inline ? inline.slice(name.length + 1) : index >= 0 ? args[index + 1] : null;
}

async function getJson(url, headers = {}) {
  const response = await fetch(url, {
    headers: { accept: 'application/vnd.github+json', 'user-agent': 'Iyun-Library-Audit', ...headers },
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) throw new Error('GET ' + url + ' failed: HTTP ' + response.status);
  return response.json();
}

function mainCategories(categories) {
  const major = new Set([
    'Talmud', 'Bavli', 'Yerushalmi', 'Mishnah', 'Tosefta', 'Tanakh',
    'Halakhah', 'Midrash', 'Chasidut', 'Musar', 'Kabbalah', 'Liturgy',
    'Responsa', 'Jewish Thought', 'Second Temple',
  ]);
  return categories.some((x) => major.has(x));
}

async function main() {
  const args = process.argv.slice(2);
  const inventoryPath = argValue(args, '--inventory') || path.join(root, 'docs/library-expansion/MASTER-INVENTORY.csv');
  const priorityPath = path.join(root, 'docs/library-expansion/SEFARIA-PRIORITY-BATCH-01.csv');
  const outDir = path.resolve(argValue(args, '--out-dir') || path.join(root, 'docs/library-expansion'));

  const sourceLock = JSON.parse(fs.readFileSync(path.join(root, 'scripts/research/source-locks.json'), 'utf8')).sefariaBooksIndex;
  const sourceUrl = 'https://raw.githubusercontent.com/Sefaria/Sefaria-Export/' + sourceLock.commit + '/' + sourceLock.file;
  const response = await fetch(sourceUrl, { signal: AbortSignal.timeout(180000) });
  if (!response.ok) throw new Error('Sefaria live books.json download failed: HTTP ' + response.status);
  const sourceText = await response.text();
  const sourceHash = createHash('sha256').update(sourceText).digest('hex');
  const sourceIndex = JSON.parse(sourceText);
  if (!Array.isArray(sourceIndex.books)) throw new Error('Sefaria books.json has no books array');

  const inventoryRows = parseCsv(fs.readFileSync(inventoryPath, 'utf8'));
  const inventoryHeaders = inventoryRows.shift() || [];
  const inventoryIndex = Object.fromEntries(inventoryHeaders.map((x, i) => [x, i]));
  const known = new Set(inventoryRows.flatMap((r) => [
    r[inventoryIndex.canonical_title], r[inventoryIndex.hebrew_title],
  ]).map(normalizeTitle).filter(Boolean));

  const priorityRows = parseCsv(fs.readFileSync(priorityPath, 'utf8'));
  const priorityHeaders = priorityRows.shift() || [];
  const priorityIndex = Object.fromEntries(priorityHeaders.map((x, i) => [x, i]));
  const curated = new Set(priorityRows.map((r) => normalizeTitle(r[priorityIndex.title])).filter(Boolean));

  const groups = new Map();
  for (const version of sourceIndex.books) {
    const key = normalizeTitle(version.title);
    if (!key) continue;
    let item = groups.get(key);
    if (!item) {
      item = {
        title: version.title,
        categories: new Set(),
        languages: new Set(),
        versionTitles: new Set(),
        versionRows: 0,
        hebrewUrl: '',
        englishUrl: '',
      };
      groups.set(key, item);
    }
    item.versionRows++;
    for (const category of version.categories || []) item.categories.add(category);
    if (version.language) item.languages.add(version.language);
    if (version.versionTitle) item.versionTitles.add(version.versionTitle);
    if (version.language === 'Hebrew' && !item.hebrewUrl) item.hebrewUrl = version.json_url || '';
    if (version.language === 'English' && !item.englishUrl) item.englishUrl = version.json_url || '';
  }

  const candidates = [...groups.values()]
    .filter((item) => !known.has(normalizeTitle(item.title)))
    .sort((a, b) => a.title.localeCompare(b.title));
  const columns = [
    'candidate_id', 'title', 'categories', 'languages', 'index_rows_versions',
    'version_titles', 'hebrew_available', 'english_available',
    'hebrew_sample_json_url', 'english_sample_json_url', 'priority',
    'match_status', 'rights_status', 'review_notes',
  ];
  const lines = [columns.join(',')];
  const tierCounts = { 'P1-curated': 0, 'P2-corpus-review': 0, 'P3-specialist': 0 };
  candidates.forEach((item, i) => {
    const categories = [...item.categories];
    const key = normalizeTitle(item.title);
    const priority = curated.has(key) ? 'P1-curated' : mainCategories(categories) ? 'P2-corpus-review' : 'P3-specialist';
    tierCounts[priority]++;
    lines.push([
      'sefaria-' + String(i + 1).padStart(5, '0'),
      item.title,
      categories.join('; '),
      [...item.languages].join('; '),
      item.versionRows,
      [...item.versionTitles].join('; '),
      item.languages.has('Hebrew') ? 'yes' : 'no',
      item.languages.has('English') ? 'yes' : 'no',
      item.hebrewUrl,
      item.englishUrl,
      priority,
      'not in Iyun exact normalized title inventory',
      'unreviewed; exact version rights API audit required',
      'Candidate requires alias/edition reconciliation, text inspection and version-specific rights review',
    ].map(csvEscape).join(','));
  });

  const summary = {
    generated_at: new Date().toISOString(),
    source: 'Sefaria-Export books.json at pinned Git commit',
    source_url: sourceUrl,
    source_sha256: sourceHash,
    source_generated_at: sourceIndex.generated_at || '',
    source_commit: sourceLock.commit,
    source_rows: sourceIndex.books.length,
    distinct_normalized_titles: groups.size,
    iyun_inventory_titles: inventoryRows.length,
    exact_normalized_matches: groups.size - candidates.length,
    unmatched_candidates: candidates.length,
    candidate_tiers: tierCounts,
    note: 'Unmatched normalized titles are candidates, not confirmed missing unique works. Aliases, transliterations, parent/volume structure and edition duplicates still require review.',
  };

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'SEFARIA-UNMATCHED-TITLE-CANDIDATES.csv'), lines.join('\n') + '\n');
  fs.writeFileSync(path.join(outDir, 'SEFARIA-INDEX-AUDIT-SUMMARY.json'), JSON.stringify(summary, null, 2) + '\n');
  console.log(JSON.stringify(summary, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error); process.exitCode = 1; });
}
