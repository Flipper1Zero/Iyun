import assert from 'node:assert';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRegistry, load, parseCsv, DECISIONS } from '../../scripts/research/build-registry.mjs';

let n = 0;
const check = (name, fn) => { fn(); n++; console.log('ok   ' + name); };
const g = (url, screening = 'Fork (1)') => ({ url, repository: 'a/b', screening_status: screening, license_signal: 'MIT', size_kb: '1', stars: '', last_activity_signal: '', description: '' });
const d = (url, decision = 'reject') => ({ url, decision, capabilities: '2,48', engine: 'ai', reason: 'Because.' });
const named = { url: 'https://github.com/A/B/', resource: 'B', section: '6A', source_line: '12', capability: 'Maps', license_or_risk: 'MIT' };

check('a quoted field keeps its commas, quotes and line breaks', () =>
  assert.deepEqual(parseCsv('a,b\n"x, ""y""\nz",2\n'), [{ a: 'x, "y"\nz', b: '2' }]));
check('the same repository in both lists is one candidate', () => {
  const r = buildRegistry([g('https://github.com/a/b')], [named], [d('https://github.com/a/b')]);
  assert.equal(r.length, 1);
  assert.equal(r[0].passes[0].line, 12);
  assert.deepEqual(r[0].capabilities, [2, 48]);
});
check('a candidate without a decision is refused', () => assert.throws(() => buildRegistry([g('https://github.com/a/b')], [], []), /No decision/));
check('an empty repository is rejected by rule', () => assert.equal(buildRegistry([g('https://github.com/a/b', 'Empty repository (1)')], [], [])[0].decision, 'reject'));
check('two decisions, an unknown address and an unknown decision are refused', () => {
  const one = [g('https://github.com/a/b')];
  assert.throws(() => buildRegistry(one, [], [d('https://github.com/a/b'), d('https://github.com/A/b')]), /Two decisions/);
  assert.throws(() => buildRegistry(one, [], [d('https://github.com/a/c')]), /unknown candidate/);
  assert.throws(() => buildRegistry(one, [], [d('https://github.com/a/b', 'approved')]), /Unknown decision/);
});

const all = load(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));
check('all 1,534 repositories are there once', () => assert.equal(all.filter((e) => e.screening).length, 1534));
check('every candidate has a known decision and a reason', () => assert(all.every((e) => DECISIONS.includes(e.decision) && e.reason)));
check('code is only offered for a trial when an open license was recorded', () => {
  const open = /\b(MIT|BSD|Apache|MPL|L?GPL|CC0|CC[- ]BY|Unlicense|OFL)/i;
  const wrong = all.filter((e) => e.decision === 'adapt' && !open.test([e.license, ...(e.passes || []).map((p) => p.licenseOrRisk)].join(' ')));
  assert.deepEqual(wrong.map((e) => e.url), []);
});
check('no email address is stored', () => assert(!/[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(JSON.stringify(all))));
console.log(`Research registry: ${n} checks passed, ${all.length} candidates`);
