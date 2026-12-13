// welcome record: per account, cleaning, chapters by length, run: node scripts/welcome-test.mjs
import { createRequire } from 'node:module';
const W = createRequire(import.meta.url)('../welcome.js');
let fail = 0;
const ok = (n, c) => {
  console.log((c ? 'ok   ' : 'FAIL ') + n);
  if (!c) fail++;
};
const store = () => {
  const m = {};
  return { m, getItem: (k) => m[k] ?? null, setItem: (k, v) => (m[k] = String(v)) };
};
const s = store();
ok('a new account has not seen it', W.load(s, 'u1').seen === false);
ok(
  'no account id saves nothing',
  W.save(s, '', { intents: ['talmid'] }) === false && W.save(s, null, {}) === false
);
W.save(s, 'u1', { intents: ['talmid', 'rebbe', 'talmid', 'made-up'], length: 'full' });
const r = W.load(s, 'u1');
ok(
  'choices are kept, repeats and unknown ones dropped',
  r.seen && r.intents.join() === 'talmid,rebbe' && r.length === 'full'
);
ok(
  'another account is separate',
  W.load(s, 'u2').seen === false && W.load(s, 'u2').intents.length === 0
);
W.save(s, 'u2', { intents: [], length: 'nonsense' });
ok(
  'skipping with no choices still counts as seen, and the length falls back to quick',
  W.load(s, 'u2').seen && W.load(s, 'u2').length === 'quick'
);
ok(
  'chapters follow the length',
  W.chaptersFor('quick').join() === 'home' &&
    W.chaptersFor('personalized').join() === 'home,gemara' &&
    W.chaptersFor('x').join() === 'home'
);
ok(
  'what comes next',
  W.nextAfter('full', 'home') === 'gemara' &&
    W.nextAfter('full', 'gemara') === null &&
    W.nextAfter('quick', 'home') === null
);
s.m[W.KEY] = '{bad';
ok('bad stored data starts clean', W.load(s, 'u1').seen === false);
s.m[W.KEY] = JSON.stringify([1, 2]);
ok('a wrong shape starts clean', W.load(s, 'u1').seen === false);
const many = store();
for (let i = 0; i < 25; i++) W.save(many, 'user' + i, { intents: ['talmid'] });
ok('only the newest accounts are kept', Object.keys(JSON.parse(many.m[W.KEY])).length === 20);
ok(
  'storage that fails says so',
  W.save(
    {
      getItem: () => null,
      setItem: () => {
        throw new Error('x');
      },
    },
    'u1',
    {}
  ) === false
);
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
