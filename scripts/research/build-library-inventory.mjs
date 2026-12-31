import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export function countSegments(value) {
  if (typeof value === 'string') return value.trim() ? 1 : 0;
  if (Array.isArray(value)) return value.reduce((n, item) => n + countSegments(item), 0);
  if (value && typeof value === 'object')
    return Object.values(value).reduce((n, item) => n + countSegments(item), 0);
  return 0;
}

export function csvEscape(value) {
  const s = String(value ?? '');
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

const columns = [
  'work_id',
  'canonical_title',
  'hebrew_title',
  'author',
  'category',
  'all_categories',
  'work_type',
  'generated_text_ref',
  'text_coverage',
  'hebrew_status',
  'english_status',
  'hebrew_segments',
  'english_segments',
  'outline_sections',
  'hebrew_edition',
  'hebrew_version_source',
  'hebrew_license',
  'english_edition',
  'english_version_source',
  'english_license',
  'rights_decision',
  'priority',
  'last_checked',
  'split_part_files',
];

export function buildInventory(rootDir) {
  const textDir = path.join(rootDir, 'texts');
  const names = JSON.parse(fs.readFileSync(path.join(textDir, 'names.json'), 'utf8'));
  const rows = [];
  const summary = {
    generated: names.generated || '',
    catalog_title_index_entries: Object.keys(names.books || {}).length,
    physical_book_json_files: 0,
    split_title_records: 0,
    titles_with_hebrew: 0,
    titles_with_english: 0,
    titles_with_both: 0,
    titles_hebrew_only: 0,
    titles_english_only: 0,
    titles_with_neither: 0,
    hebrew_segments: 0,
    english_segments: 0,
  };

  for (const [title, slug] of Object.entries(names.books || {}).sort((a, b) =>
    a[0].localeCompare(b[0])
  )) {
    const file = path.join(textDir, 'b', slug + '.json');
    if (!fs.existsSync(file)) throw Error('Missing generated book file: ' + file);
    const rec = JSON.parse(fs.readFileSync(file, 'utf8'));
    let he = countSegments(rec.he);
    let en = countSegments(rec.en);
    const partFiles = [...new Set(Object.values(rec.parts || {}))].sort();
    if (partFiles.length) {
      summary.split_title_records++;
      for (const partName of partFiles) {
        const partPath = path.join(textDir, 'b', partName + '.json');
        if (!fs.existsSync(partPath)) throw Error('Missing split book part: ' + partPath);
        const part = JSON.parse(fs.readFileSync(partPath, 'utf8'));
        he += countSegments(part.he);
        en += countSegments(part.en);
      }
    }
    const heV = rec.heV || {};
    const enV = rec.enV || {};
    const categories = rec.categories || [];
    const hasHe = he > 0;
    const hasEn = en > 0;
    summary.physical_book_json_files += 1 + partFiles.length;
    summary.titles_with_hebrew += Number(hasHe);
    summary.titles_with_english += Number(hasEn);
    summary.titles_with_both += Number(hasHe && hasEn);
    summary.titles_hebrew_only += Number(hasHe && !hasEn);
    summary.titles_english_only += Number(!hasHe && hasEn);
    summary.titles_with_neither += Number(!hasHe && !hasEn);
    summary.hebrew_segments += he;
    summary.english_segments += en;
    rows.push({
      work_id: 'iyun:' + slug,
      canonical_title: title,
      hebrew_title: rec.heTitle || '',
      author: '',
      category: categories[0] || '',
      all_categories: categories.join('; '),
      work_type: categories.some((c) => /commentary/i.test(c)) || /\bon\b/.test(title)
        ? 'commentary'
        : 'base_or_other',
      generated_text_ref: 'texts/b/' + slug + '.json',
      text_coverage: hasHe || hasEn ? 'present' : 'empty_record',
      hebrew_status: hasHe ? 'present' : 'absent',
      english_status: hasEn ? 'present' : 'absent',
      hebrew_segments: he,
      english_segments: en,
      outline_sections: (rec.outline || []).length,
      hebrew_edition: heV.title || '',
      hebrew_version_source: heV.source || '',
      hebrew_license: heV.license || '',
      english_edition: enV.title || '',
      english_version_source: enV.source || '',
      english_license: enV.license || '',
      rights_decision: 'not inferred from raw license; check generated rights manifest',
      priority: 'existing library',
      last_checked: names.generated ? new Date(names.generated).toISOString().slice(0, 10) : '',
      split_part_files: partFiles.join('; '),
    });
  }
  return { rows, summary };
}

function main() {
  const args = process.argv.slice(2);
  const outArg = args.find((x) => x.startsWith('--out-dir='));
  const outIndex = args.indexOf('--out-dir');
  const outValue = outArg
    ? outArg.slice('--out-dir='.length)
    : outIndex >= 0
      ? args[outIndex + 1]
      : null;
  const outDir = outValue ? path.resolve(outValue) : path.join(root, 'docs/library-expansion');
  const rootArg = args.find((x) => x.startsWith('--root='));
  const inventoryRoot = rootArg ? path.resolve(rootArg.slice(7)) : root;
  const { rows, summary } = buildInventory(inventoryRoot);
  fs.mkdirSync(outDir, { recursive: true });
  const csv = [
    columns.join(','),
    ...rows.map((row) => columns.map((key) => csvEscape(row[key])).join(',')),
  ].join('\n') + '\n';
  fs.writeFileSync(path.join(outDir, 'MASTER-INVENTORY.csv'), csv);
  fs.writeFileSync(path.join(outDir, 'INVENTORY-SUMMARY.json'), JSON.stringify(summary, null, 2) + '\n');
  console.log(JSON.stringify(summary, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
