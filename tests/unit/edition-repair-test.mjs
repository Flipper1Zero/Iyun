// books rebuilt from exact licensed editions, run: node tests/unit/edition-repair-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildRepair, count, fillGaps, repairEntries } from '../../scripts/lib/edition-repair.mjs';
import { classify } from '../../scripts/lib/rights-lib.mjs';
const { titles } = JSON.parse(fs.readFileSync('scripts/library-edition-repairs.json', 'utf8'));
for (const [title, r] of Object.entries(titles)) {
  assert.ok(r.editions.length && Number.isInteger(r.leavesOut) && r.leavesOut >= 0, title);
  const kept = r.editions.reduce((n, e) => n + e.segments, 0);
  assert.ok(r.leavesOut / (kept + r.leavesOut) < 0.01, title + ' leaves out too much to stand for the book');
  for (const e of r.editions) {
    assert.equal(classify(e.license), 'open', title);
    assert.match(e.url, /^https:\/\/storage\.googleapis\.com\/sefaria-export\/json\//);
    assert.ok(e.versionSource && e.segments > 0, title);
  }
}
assert.deepEqual(fillGaps([['a'], [], ['c']], [[], ['b'], ['x', 'd']]), [['a'], ['b'], ['c', 'd']], 'the first edition keeps its place');
assert.deepEqual(fillGaps({ one: ['a'] }, { one: [], two: ['b'] }), { one: ['a'], two: ['b'] });
assert.throws(() => fillGaps(['a'], { x: 'b' }), /divided differently/);
assert.equal(count([['<b></b>', 'a'], { x: ['b', ''] }]), 2, 'empty marks are no text');
const ed = (n, text) => ({ versionTitle: n, license: 'Public Domain', versionSource: 'https://example.test/' + n, url: 'u' + n, segments: count(text) });
const file = (e, text) => ({ title: 'T', language: 'he', actualLanguage: 'he', versionTitle: e.versionTitle, license: e.license, versionSource: e.versionSource, text });
const a = ed('A', [['א'], []]), b = ed('B', [[], ['ב']]), repair = { leavesOut: 1, editions: [a, b] };
const files = [file(a, [['א'], []]), file(b, [[], ['ב']])];
const built = buildRepair('T', repair, files);
assert.deepEqual(built.text, [['א'], ['ב']]);
assert.equal(built.heV.license, 'Public Domain');
assert.equal(built.heV.parts.length, 2);
assert.equal(built.heV.leavesOut, 1);
assert.equal(repairEntries('T', repair, [{ json_url: 'uB' }, { json_url: 'uA' }])[0].json_url, 'uA', 'in the listed order');
assert.throws(() => repairEntries('T', repair, [{ json_url: 'uA' }]), /missing/);
for (const [k, v] of [['license', 'unknown'], ['versionTitle', 'other'], ['versionSource', 'other'], ['language', 'en'], ['actualLanguage', 'yi'], ['title', 'other']])
  assert.throws(() => buildRepair('T', repair, [{ ...files[0], [k]: v }, files[1]]), /changed/, k);
assert.throws(() => buildRepair('T', repair, [{ ...files[0], text: [[], []] }, files[1]]), /lost text/);
assert.throws(() => buildRepair('T', { leavesOut: 0, editions: [{ ...a, license: 'unknown' }] }, [{ ...files[0], license: 'unknown' }]), /changed/, 'a listed edition needs a license too');
assert.throws(() => buildRepair('T', repair, [files[0]]), /missing/);
console.log('Edition repairs: ' + Object.keys(titles).length + ' books listed, all checks passed');
