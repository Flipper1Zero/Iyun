// tests learning-cycles.js (nach yomi and amud yomi): the documented examples of the schedules it copies, both cycle edges, and totals run: node tests/unit/cycles-test.mjs
import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath } = clientPaths;
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const C = createRequire(import.meta.url)(clientPath(root, 'learning-cycles.js'));
let failed = 0,
  total = 0;
function ok(name, condition, detail = '') {
  total++;
  if (!condition) failed++;
  console.log((condition ? '  ✓ ' : '  ✗ ') + name + (!condition && detail ? '  → ' + detail : ''));
}
const j = (x) => JSON.stringify(x);

console.log('Nach Yomi');
ok('the cycle has 742 chapters', C.TOTAL_CHAPTERS === 742, String(C.TOTAL_CHAPTERS));
// the schedule's own documented example: 8 april 2024 is i samuel 23
ok(
  '8 April 2024 is I Samuel 23',
  j(C.nachYomi(2024, 3, 8)) === j({ book: 'I Samuel', chapter: 23 }),
  j(C.nachYomi(2024, 3, 8))
);
ok(
  'the first day, 1 November 2007, is Joshua 1',
  j(C.nachYomi(2007, 10, 1)) === j({ book: 'Joshua', chapter: 1 })
);
ok('the day before the start has no reading', C.nachYomi(2007, 9, 31) === null);
ok(
  'the day after the first is Joshua 2',
  j(C.nachYomi(2007, 10, 2)) === j({ book: 'Joshua', chapter: 2 })
);
// day 742 after the start the cycle begins again
const start = new Date(Date.UTC(2007, 10, 1) + 742 * 864e5);
ok(
  'after 742 days it starts again at Joshua 1',
  j(C.nachYomi(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())) ===
    j({ book: 'Joshua', chapter: 1 })
);
const last = new Date(Date.UTC(2007, 10, 1) + 741 * 864e5);
ok(
  'and the day before is II Chronicles 36',
  j(C.nachYomi(last.getUTCFullYear(), last.getUTCMonth(), last.getUTCDate())) ===
    j({ book: 'II Chronicles', chapter: 36 })
);

console.log('Amud Yomi');
ok(
  'the cycle has 5,406 amudim in 40 tractates',
  C.TOTAL_AMUDIM === 5406 && C.SHAS.length === 40,
  String(C.TOTAL_AMUDIM)
);
const a = C.amudYomi(2024, 3, 8);
// the schedule's own documented example: 8 april 2024 is shabbat 27a
ok(
  '8 April 2024 is Shabbat 27a',
  a && a.tractate === 'Shabbat' && a.daf === 27 && a.side === 'a',
  j(a)
);
const first = C.amudYomi(2023, 9, 16);
ok(
  'the first day, 16 October 2023, is Berakhot 2a',
  first && first.tractate === 'Berakhot' && first.daf === 2 && first.side === 'a',
  j(first)
);
ok(
  'the next day is Berakhot 2b',
  j([C.amudYomi(2023, 9, 17).daf, C.amudYomi(2023, 9, 17).side]) === j([2, 'b'])
);
ok('before the start there is no reading', C.amudYomi(2023, 9, 15) === null);
const wrap = new Date(Date.UTC(2023, 9, 16) + 5406 * 864e5);
const w = C.amudYomi(wrap.getUTCFullYear(), wrap.getUTCMonth(), wrap.getUTCDate());
ok(
  'after 5,406 days it starts again at Berakhot 2a',
  w.tractate === 'Berakhot' && w.daf === 2 && w.side === 'a',
  j(w)
);
// walk the whole cycle: every amud once, tractates in order, only three tractates this site lacks
let seen = 0,
  off = [];
const names = new Set(),
  ends = {};
for (let i = 0; i < 5406; i++) {
  const d = new Date(Date.UTC(2023, 9, 16) + i * 864e5),
    r = C.amudYomi(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  seen++;
  names.add(r.tractate);
  (ends[r.cycleName] = ends[r.cycleName] || [r.daf + r.side])[1] = r.daf + r.side;
  if (!r.onSite && !off.includes(r.cycleName)) off.push(r.cycleName);
}
// the small tractates after meilah carry its page numbers on, as printed (IY-T156)
ok(
  'kinnim, tamid and midot run on from meilah, and the next begins again at 2a',
  ['Meilah', 'Kinnim', 'Tamid', 'Midot', 'Niddah'].map((n) => (ends[n] || []).join('-')).join(' ') === '2a-22a 22b-25a 25b-33b 34a-37b 2a-73a',
  JSON.stringify(ends)
);
ok('a full cycle visits 5,406 distinct days', seen === 5406);
ok(
  'the readings not on this site are only Shekalim, Kinnim and Midot',
  off.sort().join() === 'Kinnim,Midot,Shekalim',
  off.join()
);
ok(
  "the other 37 tractates are all visited under this site's names",
  names.size === 40 &&
    !names.has('Baba Kamma') &&
    !names.has('Gitin') &&
    [
      'Berakhot',
      'Bava Kamma',
      'Bava Batra',
      'Rosh Hashanah',
      'Gittin',
      'Arakhin',
      'Bekhorot',
    ].every((n) => names.has(n)),
  [...names].join()
);

console.log(failed ? `\n${failed} of ${total} checks failed` : `\nAll ${total} checks passed`);
process.exit(failed ? 1 : 0);
