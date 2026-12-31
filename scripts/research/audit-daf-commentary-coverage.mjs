import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { countSegments } from './build-library-inventory.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export function countComments(value) {
  if (!Array.isArray(value)) return 0;
  return value.filter((item) => {
    if (typeof item === 'string') return item.trim().length > 0;
    return !!item && (
      String(item.text || '').trim().length > 0 ||
      String(item.dh || '').trim().length > 0
    );
  }).length;
}

export function summarizeDaf(daf) {
  const rashiCount = countComments(daf.rashi);
  const tosafotCount = countComments(daf.tosafot);
  return {
    daf: daf.dafEn || daf.daf || daf.ref || daf.dafId || '',
    rashiCount,
    tosafotCount,
    hasRashi: rashiCount > 0 && daf.rashiName !== 'RASHBAM',
    hasRashbamFallback: rashiCount > 0 && daf.rashiName === 'RASHBAM',
    hasTosafot: tosafotCount > 0,
    rashiEnglishCount: (daf.rashi || []).filter((x) => x && typeof x.en === 'string' && x.en.trim()).length,
    tosafotEnglishCount: (daf.tosafot || []).filter((x) => x && typeof x.en === 'string' && x.en.trim()).length,
    hasGemara: String(daf.gemara || '').trim().length > 0,
  };
}

export function summarizeTractate(tractate, dapim) {
  const rows = dapim.map((d) => ({ tractate, ...summarizeDaf(d) }));
  return {
    tractate,
    dapim: rows.length,
    withRashi: rows.filter((r) => r.hasRashi).length,
    withRashbamFallback: rows.filter((r) => r.hasRashbamFallback).length,
    withRashiOrRashbam: rows.filter((r) => r.hasRashi || r.hasRashbamFallback).length,
    withTosafot: rows.filter((r) => r.hasTosafot).length,
    withBoth: rows.filter((r) => r.hasRashi && r.hasTosafot).length,
    withBothRashiOrRashbam: rows.filter((r) => (r.hasRashi || r.hasRashbamFallback) && r.hasTosafot).length,
    missingRashiOrRashbam: rows.filter((r) => !r.hasRashi && !r.hasRashbamFallback).length,
    missingTosafot: rows.filter((r) => !r.hasTosafot).length,
    missingEither: rows.filter((r) => (!r.hasRashi && !r.hasRashbamFallback) || !r.hasTosafot).length,
    missingBoth: rows.filter((r) => !r.hasRashi && !r.hasRashbamFallback && !r.hasTosafot).length,
  };
}

// Compare each absent reader layer to the corresponding canonical book at
// the identical amud slot; absence in a book is not proof of printed absence.
export function sourceAmud(book, daf) {
  const match=/^([1-9]\d*)([ab])$/.exec(daf);
  if (!match) throw Error('Invalid daf label: '+daf);
  if (!book) return { state:'book-not-indexed',segments:0 };
  if (!Array.isArray(book.he)) return { state:'source-shape-review',segments:0 };
  const index=(Number(match[1])-1)*2+(match[2]==='b'?1:0);
  const segments=countSegments(book.he[index]);
  return { state:segments?'source-present':'source-empty',segments };
}
export function classifyGap({raw,publicSource,action}) {
  if(publicSource.segments>0) return 'reader-layer-gap-review';
  if(raw.segments>0 && action==='withhold') return 'source-withheld-rights';
  if(raw.segments>0) return 'public-source-gap-review';
  if(raw.state==='source-shape-review'||publicSource.state==='source-shape-review') return 'source-shape-review';
  if(raw.state==='book-not-indexed') return 'acquire-or-reconcile-source';
  return 'source-empty-check-printed-edition';
}
export function traceGaps(rows, readRaw, readPublic, decisionFor) {
  const gaps=[];
  for(const r of rows) {
    const layers=[];
    if(!r.hasRashi&&!r.hasRashbamFallback) layers.push('Rashi','Rashbam');
    if(!r.hasTosafot) layers.push('Tosafot');
    for(const layer of layers) {
      const title=layer+' on '+r.tractate;
      const raw=sourceAmud(readRaw(title),r.daf);
      // Rashbam is a fallback, not a separate mandatory commentary on every page.
      if(layer==='Rashbam'&&raw.state==='book-not-indexed') continue;
      const publicSource=sourceAmud(readPublic(title),r.daf),action=decisionFor(title)||'not-indexed';
      gaps.push({tractate:r.tractate,daf:r.daf,layer,title,sourceState:raw.state,sourceSegments:raw.segments,
        publicState:publicSource.state,publicSegments:publicSource.segments,rightsAction:action,
        status:classifyGap({raw,publicSource,action})});
    }
  }
  return gaps;
}

export function commentaryCoverage(index) {
  const rows = [];
  for (const [tractate, list] of Object.entries(index || {})) {
    for (const item of list || []) {
      const amudim = Array.isArray(item.a) ? item.a : String(item.a || '').split(',');
      const cleaned = amudim.map((x) => String(x).trim()).filter(Boolean);
      rows.push({
        tractate,
        title: item.t || '',
        hebrewTitle: item.h || '',
        amudCount: cleaned.length,
        amudim: cleaned.join(';'),
      });
    }
  }
  return rows.sort((a, b) => a.tractate.localeCompare(b.tractate) || a.title.localeCompare(b.title));
}

export function marginCoverage(files, allTractates, slugToTitle = {}) {
  const present = new Map();
  for (const file of files || []) {
    const name = path.basename(file, '.json');
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    const identifiers = [doc.tractate, name].filter(Boolean);
    const tractate = identifiers
      .map((value) => slugToTitle[String(value).toLowerCase().replace(/[^a-z0-9]/g, '')])
      .find(Boolean) || doc.tractate || name;
    const key = String(tractate).toLowerCase().replace(/[^a-z0-9]/g, '');
    const dapim = doc.dapim || doc.dafim || {};
    const row = {
      tractate,
      amudCount: Object.keys(dapim).length,
      markerCount: Object.values(dapim).reduce((n, d) => n + (Array.isArray(d?.refs) ? d.refs.length : 0), 0),
      source: doc.source || '',
      status: 'imported',
    };
    const existing = present.get(key);
    if (!existing || row.amudCount > existing.amudCount || row.markerCount > existing.markerCount) {
      present.set(key, row);
    }
  }
  const rows = [...present.values()];
  for (const tractate of allTractates || []) {
    const key = String(tractate).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!present.has(key)) {
      rows.push({ tractate, amudCount: 0, markerCount: 0, source: '', status: 'no imported margin file' });
    }
  }
  return rows.sort((a, b) => a.tractate.localeCompare(b.tractate));
}

function csvEscape(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

function writeCsv(file, columns, rows) {
  fs.writeFileSync(
    file,
    [columns.join(','), ...rows.map((row) => columns.map((c) => csvEscape(row[c])).join(','))].join('\n') + '\n'
  );
}

function argValue(args, name) {
  const inline = args.find((x) => x.startsWith(name + '='));
  const i = args.indexOf(name);
  return inline ? inline.slice(name.length + 1) : i >= 0 ? args[i + 1] : null;
}

function readBerakhot(dist) {
  const file = fs.existsSync(path.join(dist, 'js', 'daf-data.js'))
    ? path.join(dist, 'js', 'daf-data.js')
    : path.join(dist, 'daf-data.js');
  const window = {};
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), { window, console }, { timeout: 10000 });
  if (!Array.isArray(window.IYUN_DAFS)) throw Error('Berakhot daf data did not initialize');
  return window.IYUN_DAFS;
}

function main() {
  const args = process.argv.slice(2);
  const dist = path.resolve(argValue(args, '--dist') || path.join(root, 'dist'));
  const outDir = path.resolve(argValue(args, '--out-dir') || path.join(root, 'docs/library-expansion'));
  const textDir = path.join(dist, 'texts');
  const names = JSON.parse(fs.readFileSync(path.join(textDir, 'names.json'), 'utf8'));
  const rights = JSON.parse(fs.readFileSync(path.join(textDir, 'rights-manifest.json'), 'utf8'));
  if (!rights.production || rights.policy !== 'allow-nc') {
    throw Error('Daf commentary coverage must be audited against the allow-nc production rights-filtered build');
  }

  const sourceNames = JSON.parse(fs.readFileSync(path.join(root, 'texts', 'names.json'), 'utf8'));
  const allDafNames = sourceNames.dafs || names.dafs || {};
  const tractates = [{ title: 'Berakhot', dapim: readBerakhot(dist), action: 'hand-built reader', reason: '' }];

  for (const [title, slug] of Object.entries(allDafNames)) {
    if (title === 'Berakhot') continue;
    const file = path.join(textDir, 'daf', slug + '.json');
    const rightsEntry = rights.dafs?.[title] || {};
    const action = rightsEntry.action || 'ship';
    const reason = rightsEntry.reason || '';
    if (!fs.existsSync(file)) {
      tractates.push({ title, dapim: [], action, reason });
      continue;
    }
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    tractates.push({ title, dapim: doc.dapim || [], action, reason });
  }

  const dafRows = [], tractateRows = [];
  for (const item of tractates) {
    const summary = summarizeTractate(item.title, item.dapim);
    summary.rightsAction = item.action;
    summary.rightsReason = item.reason || '';
    tractateRows.push(summary);
    for (const daf of item.dapim) {
      dafRows.push({ tractate: item.title, ...summarizeDaf(daf), rightsAction: item.action, rightsReason: item.reason || '' });
    }
  }

  // Cache only the books touched by absent layers; no whole-library rescan.
  function bookReader(dir, index) {
    const cache=new Map();
    return (title)=>{
      if(cache.has(title)) return cache.get(title);
      const slug=index.books?.[title];
      if(!slug) { cache.set(title,null); return null; }
      if(!/^[a-z0-9-]+$/i.test(slug)) throw Error('Invalid source slug: '+slug);
      const file=path.join(dir,'b',slug+'.json');
      if(!fs.existsSync(file)) throw Error('Indexed source file absent: '+title);
      const rec=JSON.parse(fs.readFileSync(file,'utf8'));
      cache.set(title,rec);
      return rec;
    };
  }
  const gaps=traceGaps(dafRows,bookReader(path.join(root,'texts'),sourceNames),bookReader(textDir,names),
    title=>rights.books?.[sourceNames.books?.[title]]?.action);
  const gapCounts={};
  for(const row of gaps) gapCounts[row.status]=(gapCounts[row.status]||0)+1;

  const commentaryPath = path.join(textDir, 'commentary-index.json');
  const cIndex = fs.existsSync(commentaryPath) ? JSON.parse(fs.readFileSync(commentaryPath, 'utf8')) : {};
  const cRows = commentaryCoverage(cIndex);
  const marginDir = path.join(dist, 'margins', 'ein-mishpat');
  const marginFiles = fs.existsSync(marginDir)
    ? fs.readdirSync(marginDir).filter((x) => x.endsWith('.json')).map((x) => path.join(marginDir, x))
    : [];
  const slugToTitle = Object.fromEntries(Object.entries(allDafNames).flatMap(([title, slug]) => [
    [String(slug).toLowerCase().replace(/[^a-z0-9]/g, ''), title],
    [String(title).toLowerCase().replace(/[^a-z0-9]/g, ''), title],
  ]));
  const mRows = marginCoverage(marginFiles, tractates.map((x) => x.title), slugToTitle);

  const totals = tractateRows.reduce((a, r) => {
    for (const key of [
      'dapim', 'withRashi', 'withRashbamFallback', 'withRashiOrRashbam', 'withTosafot',
      'withBoth', 'withBothRashiOrRashbam', 'missingRashiOrRashbam', 'missingTosafot',
      'missingEither', 'missingBoth',
    ]) a[key] += r[key];
    return a;
  }, {
    dapim: 0, withRashi: 0, withRashbamFallback: 0, withRashiOrRashbam: 0, withTosafot: 0,
    withBoth: 0, withBothRashiOrRashbam: 0, missingRashiOrRashbam: 0, missingTosafot: 0,
    missingEither: 0, missingBoth: 0,
  });

  const gilyon = cRows.filter((r) => /^Gilyon HaShas on /.test(r.title));
  const rabbeinuChananel = cRows.filter((r) => /^Rabbeinu Chananel on /.test(r.title));
  const ravNissim = cRows.filter((r) => /^Rav Nissim Gaon on /.test(r.title));
  const mesorat = cRows.filter((r) => /Mesorat HaShas|Masoret HaShas/i.test(r.title));
  const summary = {
    generated_at: new Date().toISOString(),
    source: 'post-rights-filter allow-nc production dist',
    rights_policy: rights.policy,
    totals,
    gap_triage: { layer_checks: gaps.length, statuses: gapCounts },
    tractates: tractateRows,
    other_commentaries: {
      totalCommentaryBooks: cRows.length,
      gilyonHaShas: gilyon,
      rabbeinuChananel,
      ravNissimGaon: ravNissim,
      mesoratHaShas: mesorat,
      allCommentaryBooks: cRows,
    },
    einMishpat: {
      tractatesWithFile: mRows.filter((r) => r.status === 'imported').length,
      totalAmudim: mRows.reduce((n, r) => n + r.amudCount, 0),
      totalMarkers: mRows.reduce((n, r) => n + r.markerCount, 0),
      coverage: mRows,
    },
    notes: [
      'Rashbam is counted as the expected primary commentary on Bava Batra, not as a missing Rashi layer.',
      'Missing-either counts a daf lacking either required layer; missing-both counts those lacking both.',
      'Presence of a commentary on an amud does not prove that its source text is complete or editorially reviewed.',
      'No imported Ein Mishpat file means no imported margin data, not proof that the printed page has no references.',
      'This report measures the public allow-nc production build after rights filtering.',
    ],
  };

  fs.mkdirSync(outDir, { recursive: true });
  writeCsv(path.join(outDir, 'DAF-COMMENTARY-COVERAGE.csv'),
    ['tractate', 'daf', 'rashiCount', 'tosafotCount', 'hasRashi', 'hasRashbamFallback', 'hasTosafot', 'rashiEnglishCount', 'tosafotEnglishCount', 'hasGemara', 'rightsAction', 'rightsReason'], dafRows);
  writeCsv(path.join(outDir, 'DAF-GAP-TRIAGE.csv'),
    ['tractate','daf','layer','title','sourceState','sourceSegments','publicState','publicSegments','rightsAction','status'],gaps);
  writeCsv(path.join(outDir, 'DAF-TRACTATE-COVERAGE.csv'),
    ['tractate', 'dapim', 'withRashi', 'withRashbamFallback', 'withRashiOrRashbam', 'withTosafot', 'withBoth', 'withBothRashiOrRashbam', 'missingRashiOrRashbam', 'missingTosafot', 'missingEither', 'missingBoth', 'rightsAction', 'rightsReason'], tractateRows);
  writeCsv(path.join(outDir, 'DAF-OTHER-COMMENTARIES.csv'),
    ['tractate', 'title', 'hebrewTitle', 'amudCount', 'amudim'], cRows);
  writeCsv(path.join(outDir, 'DAF-EIN-MISHPAT-COVERAGE.csv'),
    ['tractate', 'amudCount', 'markerCount', 'source', 'status'], mRows);
  fs.writeFileSync(path.join(outDir, 'DAF-COMMENTARY-COVERAGE-SUMMARY.json'), JSON.stringify(summary, null, 2) + '\n');
  console.log(JSON.stringify({
    totals,
    tractates: tractateRows.length,
    otherCommentaryBooks: cRows.length,
    gilyonHaShasBooks: gilyon.length,
    einMishpatTractates: summary.einMishpat.tractatesWithFile,
    einMishpatAmudim: summary.einMishpat.totalAmudim,
  }, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
