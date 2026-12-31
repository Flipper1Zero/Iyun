import { readFileSync, existsSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inventory, identity } from '../../scripts/research/report-register.mjs';

const pin = 'a'.repeat(40);
const report = [
  '### Pass 1',
  '[other](https://example.org/guide)',
  '[tree](https://github.com/A/B/tree/main)',
  '[version](https://github.com/a/b/commit/' + pin + ')',
  '# Appendix A',
  '## Fork (1)',
  '- [repo](https://github.com/a/B.git)',
  '# Appendix B',
  '1. **S** [repo](https://github.com/A/b)',
].join('\n');

test('merge discovery orders but keep exact pins and other sites distinct', () => {
  const result = inventory(report, 1);
  assert.equal(result.inventorySize, 1);
  assert.equal(result.screens.Fork, 1);
  assert.equal(result.entries.length, 3);
  const [, repo, pinned] = result.entries;
  assert.deepEqual(repo.occurrences.map((row) => row.line), [3, 7, 9]);
  assert.equal(repo.occurrences[2].signal, 'S');
  assert.equal(pinned.commit, pin);
  for (const item of result.entries) {
    assert.equal(item.status, 'hold');
    assert.equal(item.permission, null);
    assert.ok(Object.values(item.terms).every((term) => term === null));
  }
});

test('incomplete, duplicate or mismatched inventories do not pass', () => {
  assert.throws(() => inventory(report), /Incomplete/);
  assert.throws(() => inventory(report.replace('A/b)', 'A/c)'), 1), /mismatch/);
  assert.throws(() => inventory(report + '\n2. **D** [again](https://github.com/a/B)', 1));
  assert.throws(() => identity('https://owner@example.org/a'));
  assert.throws(() => identity('file:///tmp/source'));
});

test('all historical capabilities name existing entry points and regression suites', () => {
  const root = new URL('../../', import.meta.url);
  const coverage = readFileSync(new URL('docs/implementation/RESEARCH-COVERAGE.md', root), 'utf8');
  const rows = coverage.split('\n').filter((line) => /^\| \d+ \|/.test(line));
  assert.equal(rows.length, 87);
  rows.forEach((line, i) => {
    const [, id, , modules, suite] = line.split('|').map((cell) => cell.trim());
    assert.equal(Number(id), i + 1);
    const names = [...modules.matchAll(/`([\w-]+\.js)`/g)];
    assert.ok(names.length, id);
    for (const [, file] of names) assert.ok(existsSync(new URL('src/js/' + file, root)), file);
    assert.match(suite, /^`(browser|unit|integration)\/[\w-]+\.mjs`$/);
    assert.ok(existsSync(new URL('tests/' + suite.slice(1, -1), root)), suite);
  });
});
