import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  classifyTeiReadiness,
  normalizeTeiTitle,
  parseTeiProject,
  stripXmlText,
} from '../lib/opensiddur-tei.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export function csvEscape(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

export function groupProjects(projects) {
  const groups = new Map();
  for (const project of projects) {
    const key = project.canonical_work_id || normalizeTeiTitle(project.title) || project.slug;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(project);
  }
  return [...groups.entries()].map(([key, rows]) => ({
    work_key: key,
    title: rows[0].title,
    alternate_titles: [...new Set(rows.flatMap((x) => [x.alternate_titles, x.title]).filter(Boolean))].join('; '),
    project_count: rows.length,
    languages: [...new Set(rows.map((x) => x.language).filter(Boolean))].join('; '),
    licenses: [...new Set(rows.map((x) => x.license).filter(Boolean))].join('; '),
    license_classes: [...new Set(rows.map((x) => x.license_class))].join('; '),
    project_kinds: [...new Set(rows.map((x) => x.project_kind))].join('; '),
    content_projects: rows.filter((x) => x.content_files > 0 && x.text_chars > 200).length,
    total_text_chars: rows.reduce((n, x) => n + x.text_chars, 0),
    slugs: rows.map((x) => x.slug).join('; '),
    exact_title_match: rows.some((x) => x.match_status === 'exact-title-match'),
  }));
}

function walkFiles(dir) {
  const out = [];
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) out.push(...walkFiles(full));
    else if (item.isFile()) out.push(full);
  }
  return out;
}

function parseCsv(input) {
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

function inventoryTitleSet(csvPath) {
  const rows = parseCsv(fs.readFileSync(csvPath, 'utf8'));
  const headers = rows.shift() || [];
  const ix = Object.fromEntries(headers.map((x, i) => [x, i]));
  return new Set(rows.flatMap((r) => [r[ix.canonical_title], r[ix.hebrew_title]])
    .map(normalizeTeiTitle).filter(Boolean));
}

function inspectProject(projectDir, slug, knownTitles) {
  const indexPath = path.join(projectDir, 'index.xml');
  if (!fs.existsSync(indexPath)) return null;
  const indexXml = fs.readFileSync(indexPath, 'utf8');
  const meta = parseTeiProject(indexXml, slug);
  const files = walkFiles(projectDir);
  const xmlFiles = files.filter((f) => f.toLowerCase().endsWith('.xml'));
  const contentFiles = xmlFiles.filter((f) => path.resolve(f) !== path.resolve(indexPath));
  let textChars = 0, textElements = 0, transclusions = meta.transclusion_count;
  for (const file of contentFiles) {
    const xml = fs.readFileSync(file, 'utf8');
    textChars += stripXmlText(xml).length;
    textElements += (xml.match(/<tei:(?:p|l|ab|seg|head|item|cell|lg|q|quote|cit)\b/g) || []).length;
    transclusions += (xml.match(/<j:transclude\b/g) || []).length;
  }
  const project = {
    ...meta,
    path: path.relative(path.dirname(path.dirname(projectDir)), projectDir).replace(/\\/g, '/'),
    project_files: files.length,
    xml_files: xmlFiles.length,
    content_files: contentFiles.length,
    bytes: files.reduce((n, f) => n + fs.statSync(f).size, 0),
    text_chars: textChars,
    text_elements: textElements,
    transclusion_count: transclusions,
  };
  project.match_status = project.exact_title_keys.some((x) => knownTitles.has(x))
    ? 'exact-title-match'
    : 'unmatched-exact-title-review';
  project.rights_review = project.license_class === 'public-domain-or-cc0'
    ? (project.publication_year && project.publication_year > 1928 ? 'verify-underlying-rights' : 'pd-or-cc0-candidate')
    : ['cc-by', 'cc-by-sa'].includes(project.license_class)
      ? (project.publication_year && project.publication_year > 1928 ? 'verify-license-authority' : 'open-license-review')
      : 'rights-hold';
  project.import_readiness = classifyTeiReadiness(project);
  const coreKinds = new Set(['siddur', 'machzor', 'haggadah', 'selichot', 'psalms', 'piyyut', 'tanakh-or-chumash', 'birkat-hamazon', 'liturgy-other']);
  project.priority = coreKinds.has(project.project_kind)
    ? (project.text_chars > 500 && ['pd-or-cc0-candidate', 'open-license-review'].includes(project.rights_review) ? 'P1-core-liturgy-review' : 'P2-liturgy-review')
    : 'P3-specialist-review';
  return project;
}

async function main() {
  const args = process.argv.slice(2);
  const inline = args.find((x) => x.startsWith('--out-dir='));
  const oi = args.indexOf('--out-dir');
  const outDir = path.resolve(inline ? inline.slice('--out-dir='.length) : oi >= 0 ? args[oi + 1] : path.join(root, 'docs/library-expansion'));
  const inventoryInline = args.find((x) => x.startsWith('--inventory='));
  const ii = args.indexOf('--inventory');
  const inventoryPath = inventoryInline ? inventoryInline.slice('--inventory='.length) : ii >= 0 ? args[ii + 1] : path.join(root, 'docs/library-expansion/MASTER-INVENTORY.csv');
  const lock = JSON.parse(fs.readFileSync(path.join(root, 'scripts/research/source-locks.json'), 'utf8')).opensiddurProjects;
  const checkout = path.join(os.tmpdir(), 'opensiddur-projects-' + process.pid);
  const clone = execFileSync('git', ['clone', '--depth', '1', '--branch', 'main', lock.repository, checkout], { encoding: 'utf8', stdio: 'ignore' });
  void clone;
  const actualCommit = execFileSync('git', ['-C', checkout, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const actualCommitDate = execFileSync('git', ['-C', checkout, 'show', '-s', '--format=%cI', 'HEAD'], { encoding: 'utf8' }).trim();
  if (actualCommit !== lock.commit) throw new Error('Open Siddur project source moved: expected ' + lock.commit + ', got ' + actualCommit);

  const knownTitles = inventoryTitleSet(inventoryPath);
  const projectRoot = path.join(checkout, 'project');
  const slugs = fs.readdirSync(projectRoot, { withFileTypes: true }).filter((x) => x.isDirectory()).map((x) => x.name).sort();
  const projects = [];
  for (const slug of slugs) {
    const row = inspectProject(path.join(projectRoot, slug), slug, knownTitles);
    if (row) projects.push(row);
  }
  const works = groupProjects(projects);
  const candidateRows = projects.filter((x) =>
    x.priority !== 'P3-specialist-review' &&
    ['pd-or-cc0-candidate', 'open-license-review'].includes(x.rights_review) &&
    x.text_chars > 500
  );

  const projectColumns = [
    'slug', 'title', 'alternate_titles', 'language', 'title_language', 'author',
    'contributors', 'publication_year', 'urn', 'canonical_work_id', 'license',
    'license_url', 'license_class', 'rights_review', 'project_kind', 'project_files',
    'xml_files', 'content_files', 'bytes', 'text_chars', 'text_elements',
    'transclusion_count', 'match_status', 'priority', 'import_readiness', 'path',
  ];
  const workColumns = [
    'work_key', 'title', 'alternate_titles', 'project_count', 'languages',
    'licenses', 'license_classes', 'project_kinds', 'content_projects',
    'total_text_chars', 'slugs', 'exact_title_match',
  ];
  const writeCsv = (name, columns, rows) => {
    fs.writeFileSync(path.join(outDir, name), [
      columns.join(','),
      ...rows.map((row) => columns.map((key) => csvEscape(row[key])).join(',')),
    ].join('\n') + '\n');
  };
  fs.mkdirSync(outDir, { recursive: true });
  writeCsv('OPENSIDDUR-TEI-PROJECT-INVENTORY.csv', projectColumns, projects);
  writeCsv('OPENSIDDUR-TEI-WORK-INVENTORY.csv', workColumns, works);
  writeCsv('OPENSIDDUR-TEI-IMPORT-CANDIDATES.csv', projectColumns, candidateRows);

  const counts = {
    projects: projects.length,
    unique_canonical_works: works.length,
    project_files: projects.reduce((n, x) => n + x.project_files, 0),
    xml_files: projects.reduce((n, x) => n + x.xml_files, 0),
    source_bytes: projects.reduce((n, x) => n + x.bytes, 0),
    projects_with_local_content: projects.filter((x) => x.content_files > 0 && x.text_chars > 200).length,
    core_liturgy_projects: projects.filter((x) => x.priority !== 'P3-specialist-review').length,
    import_candidates_for_human_review: candidateRows.length,
    exact_title_matches_to_iyun: projects.filter((x) => x.match_status === 'exact-title-match').length,
    license_classes: Object.fromEntries([...new Set(projects.map((x) => x.license_class))].map((key) => [key, projects.filter((x) => x.license_class === key).length])),
    project_kinds: Object.fromEntries([...new Set(projects.map((x) => x.project_kind))].map((key) => [key, projects.filter((x) => x.project_kind === key).length])),
    languages: Object.fromEntries([...new Set(projects.map((x) => x.language).filter(Boolean))].map((key) => [key, projects.filter((x) => x.language === key).length])),
  };
  const summary = {
    generated_at: new Date().toISOString(),
    source_repository: lock.repository,
    source_commit: actualCommit,
    source_commit_date: actualCommitDate,
    source_index: 'project/*/index.xml TEI headers',
    counts,
    note: 'Projects are editions, language variants, source texts and composites—not automatically unique sefarim. Modern source editions require underlying-rights verification even when a TEI license is stated. Composite/transclusion projects must be resolved before import.',
  };
  fs.writeFileSync(path.join(outDir, 'OPENSIDDUR-TEI-SUMMARY.json'), JSON.stringify(summary, null, 2) + '\n');
  console.log(JSON.stringify(summary, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error); process.exitCode = 1; });
}
