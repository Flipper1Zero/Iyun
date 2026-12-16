// fnd-03: rights decisions, run: node tests/unit/rights-lib-test.mjs
import { classify, policyAllows, decideBook, editionDigest, loadOverrides } from '../../scripts/lib/rights-lib.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
let failed = 0,
  total = 0;
const ok = (n, c) => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n);
};
for (const l of ['Public Domain', 'PD', 'CC0', 'CC-BY', 'cc-by-sa', 'CC-BY-SA'])
  ok(l + ' is open', classify(l) === 'open');
for (const l of ['CC-BY-NC', 'CC-BY-NC-SA', 'cc-by-nc'])
  ok(l + ' is non-commercial', classify(l) === 'nc');
for (const l of ['', undefined, null, 'unknown', '(none)', 'All rights reserved', 'CC-BY-ND'])
  ok(JSON.stringify(l) + ' is unknown', classify(l) === 'unknown');
ok('mixed open + nc is nc', classify('CC0; CC-BY-NC') === 'nc');
ok('mixed open + unknown is unknown', classify('CC0; (none)') === 'unknown');
ok(
  'unknown never ships under any policy',
  !policyAllows('unknown', 'allow-nc') && !policyAllows('unknown', 'open')
);
ok('nc ships only under allow-nc', policyAllows('nc', 'allow-nc') && !policyAllows('nc', 'open'));
const rec = (h, e, extra = {}) => ({
  title: 'T',
  he: ['x'],
  en: e === null ? undefined : ['y'],
  heV: { title: 'H', license: h },
  enV: e === null ? undefined : { title: 'E', license: e },
  ...extra,
});
ok(
  'transition policy keeps unstated-license editions shipping but flags them',
  policyAllows('unknown', 'transition') &&
    decideBook(rec('unknown', 'CC0'), 's', 'transition').action === 'ship' &&
    decideBook(rec('unknown', 'CC0'), 's', 'transition').he.unreviewed === true &&
    decideBook(rec('unknown', 'CC0'), 's', 'allow-nc').action === 'withhold'
);
ok('open Hebrew + open English ships', decideBook(rec('CC0', 'CC-BY'), 's').action === 'ship');
ok('unknown Hebrew is withheld', decideBook(rec('unknown', 'CC0'), 's').action === 'withhold');
ok('missing Hebrew license is withheld', decideBook(rec('', null), 's').action === 'withhold');
ok(
  'unknown English is stripped, Hebrew kept',
  decideBook(rec('CC0', 'unknown'), 's').action === 'strip-en'
);
ok(
  'nc English ships by default, is stripped under open policy',
  decideBook(rec('CC0', 'CC-BY-NC'), 's').action === 'ship' &&
    decideBook(rec('CC0', 'CC-BY-NC'), 's', 'open').action === 'strip-en'
);
const mixed = rec('CC0; (none)', null, {
  heV: {
    title: 'a',
    license: 'CC0; (none)',
    mixed: true,
    parts: [
      { title: 'a', license: 'CC0' },
      { title: 'b', license: '' },
    ],
  },
});
ok(
  'a mixed Hebrew text with one unlicensed part is withheld, not credited to the first edition',
  decideBook(mixed, 's').action === 'withhold' && decideBook(mixed, 's').he.mixed === true
);
const r1 = rec('unknown', 'CC0');
const good = {
  he: {
    license: 'open',
    edition: r1.heV.title,
    sha256: editionDigest(r1.he),
    source: r1.heV.source,
  },
};
ok(
  'an override naming the exact edition and text digest clears it',
  decideBook(r1, 's', 'allow-nc', { s: good }).action === 'ship'
);
ok(
  'a slug-only string override clears nothing',
  decideBook(r1, 's', 'allow-nc', { s: { he: 'open' } }).action === 'withhold'
);
ok(
  'an override for another edition title does not apply',
  decideBook(r1, 's', 'allow-nc', { s: { he: { ...good.he, edition: 'Other edition' } } })
    .action === 'withhold'
);
ok(
  'an override for a different revision (digest) does not apply',
  decideBook({ ...r1, he: { ...r1.he, extra: 'x' } }, 's', 'allow-nc', { s: good }).action ===
    'withhold'
);
ok(
  'an override for a different source url does not apply',
  decideBook(r1, 's', 'allow-nc', {
    s: { he: { ...good.he, source: 'https://elsewhere.example' } },
  }).action === 'withhold'
);
ok(
  'book with no text at all ships',
  decideBook({ title: 'outline', outline: [] }, 's').action === 'ship'
);
const { classifySentence, decideDaf } = await import('../../scripts/lib/rights-lib.mjs');
ok('no-derivatives credits are not mistaken for open or NC licenses', classifySentence('Edition · CC-BY-ND') === 'unknown' && classifySentence('Edition · CC-BY-NC-ND') === 'unknown' && classify('CC-BY-NC-ND') === 'unknown');
ok(
  'a daf layer sentence is classified by its named licenses',
  classifySentence('Vilna Talmud (public domain), digitized on Hebrew Wikisource (CC-BY-SA)') ===
    'open' &&
    classifySentence('William Davidson Edition - English · CC-BY-NC (non-commercial)') === 'nc' &&
    classifySentence('Some edition') === 'unknown'
);
const dafRec = {
  sources: {
    gemara: 'Vilna (public domain), Wikisource (CC-BY-SA)',
    rashi: 'Rashi (public domain)',
    english: 'William Davidson Edition - English · CC-BY-NC',
  },
};
ok(
  'daf: NC English ships by default and is stripped under the open policy, Hebrew is kept',
  decideDaf(dafRec, 'allow-nc').action === 'ship' && decideDaf(dafRec, 'open').action === 'strip-en'
);
ok(
  'daf: an unlicensed Hebrew layer withholds the tractate under enforcement but not in transition',
  decideDaf({ sources: { gemara: 'No license named' } }, 'allow-nc').action === 'withhold' &&
    decideDaf({ sources: { gemara: 'No license named' } }, 'transition').action === 'ship'
);
ok(
  'daf: a file with no gemara source is never shipped',
  decideDaf({ sources: { rashi: 'x (public domain)' } }, 'transition').action === 'withhold'
);
const dr = { sources: { gemara: 'Mystery' }, dapim: { '2a': { gemara: 'x' } } };
ok(
  'daf: an override naming the exact sentence and digest clears one layer',
  decideDaf(dr, 'allow-nc', {
    gemara: { license: 'open', sentence: 'Mystery', sha256: editionDigest(dr.dapim) },
  }).action === 'ship'
);
ok(
  'daf: a bare-string or wrong-sentence override clears nothing',
  decideDaf(dr, 'allow-nc', { gemara: 'open' }).action === 'withhold' &&
    decideDaf(dr, 'allow-nc', {
      gemara: { license: 'open', sentence: 'Other', sha256: editionDigest(dr.dapim) },
    }).action === 'withhold'
);
// project holds: a book the project keeps back is withheld or loses its english whatever its license says
{
  const holds = (h) => Object.defineProperty({}, '__holds', { value: h, enumerable: false });
  const open = rec('CC0', 'CC-BY');
  ok('a withhold hold withholds an open book', decideBook(open, 's', 'allow-nc', holds({ T: { action: 'withhold', reason: 'r' } })).action === 'withhold');
  ok('and says why', decideBook(open, 's', 'allow-nc', holds({ T: { action: 'withhold', reason: 'r' } })).held === 'r');
  ok('a strip-en hold keeps the Hebrew and drops the English', decideBook(open, 's', 'allow-nc', holds({ T: { action: 'strip-en', reason: 'r' } })).action === 'strip-en');
  const enOnly = { title: 'T', en: ['y'], enV: { title: 'E', license: 'CC-BY' } };
  ok('an English-only book with its English held is withheld', decideBook(enOnly, 's', 'allow-nc', holds({ T: { action: 'strip-en', reason: 'r' } })).action === 'withhold');
  ok('a hold never loosens a decision', decideBook(rec('unknown', 'CC0'), 's', 'allow-nc', holds({ T: { action: 'strip-en', reason: 'r' } })).action === 'withhold');
  ok('a hold on another title changes nothing', decideBook(open, 's', 'allow-nc', holds({ U: { action: 'withhold', reason: 'r' } })).action === 'ship');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'holds-'));
  fs.mkdirSync(path.join(dir, 'scripts'));
  fs.writeFileSync(path.join(dir, 'scripts', 'rights-holds.json'), JSON.stringify({ titles: { T: { action: 'withhold', reason: 'r' }, U: { action: 'withhold' }, V: { action: 'ship', reason: 'r' } } }));
  const ov = loadOverrides(dir);
  ok('holds need a reason and a known action', Object.keys(ov.__holds).join() === 'T');
  ok('holds are not mistaken for a slug clearance', !Object.keys(ov).includes('__holds'));
  ok('the repository holds load and keep Kol Dodi Dofek out', loadOverrides(path.resolve('.')).__holds['Kol Dodi Dofek']?.action === 'withhold');
}
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
