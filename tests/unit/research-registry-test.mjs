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
check('a damaged file is refused instead of read short', () => {
  assert.throws(() => parseCsv('a,b\n"x,1\n2,3\n'), /never closed/);
  assert.throws(() => parseCsv('a,b\nx\n'), /1 fields/);
  assert.throws(() => parseCsv('a,b\nx,y,z\n'), /3 fields/);
  assert.deepEqual(parseCsv('\ufeffa,b\nx,\n'), [{ a: 'x', b: '' }]);
});
check('the same site with and without www is one candidate', () =>
  assert.equal(buildRegistry([], [{ ...named, url: 'https://www.example.test/' }, { ...named, url: 'https://example.test' }], [d('https://example.test')])[0].passes.length, 2));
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
  assert.throws(() => buildRegistry(one, [], [{ ...d('https://github.com/a/b'), engine: 'magic' }]), /Unknown engine/);
  assert.throws(() => buildRegistry(one, [], [{ ...d('https://github.com/a/b'), capabilities: '88' }]), /Unknown capability/);
});

const all = load(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));
check('all 1,534 repositories are there once', () => assert.equal(all.filter((e) => e.screening).length, 1534));
check('no row of the hand-made register is lost', () => assert.equal(all.reduce((s, e) => s + (e.passes?.length || 0), 0), 875));
check('every candidate has a known decision and a reason', () => assert(all.every((e) => DECISIONS.includes(e.decision) && e.reason)));
check('code is only offered for a trial when a note names an open license without a doubt', () => {
  const open = /\b(MIT|BSD|Apache|MPL|L?GPL|CC0|CC[- ]BY(?![- ](NC|ND))|Unlicense|OFL)/i, doubt = /\b(no license|unconfirmed|unlicensed|hold)\b|\?/i;
  const wrong = all.filter((e) => ['adapt', 'adopt'].includes(e.decision) && ![e.license, ...(e.passes || []).map((p) => p.licenseOrRisk)].some((l) => l && open.test(l) && !doubt.test(l)));
  assert.deepEqual(wrong.map((e) => [e.url, e.decision, e.license, ...(e.passes || []).map((p) => p.licenseOrRisk)]), []);
});
check('no email address is stored', () => assert(!/[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(JSON.stringify(all))));
console.log(`Research registry: ${n} checks passed, ${all.length} candidates`);
