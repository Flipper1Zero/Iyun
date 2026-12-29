import assert from 'node:assert/strict';
import { csvEscape, licenseDecision, parseCsv } from '../../scripts/research/audit-sefaria-versions.mjs';

assert.deepEqual(parseCsv('a,b\n1,"two, too"\n3,"say ""hi"""\n'), [
  ['a', 'b'], ['1', 'two, too'], ['3', 'say "hi"'],
]);
assert.equal(csvEscape('plain'), 'plain');
assert.equal(csvEscape('a,b'), '"a,b"');
assert.equal(csvEscape('say "hi"'), '"say ""hi"""');
assert.deepEqual(licenseDecision('Public Domain'), { licenseClass: 'open', allowed: true });
assert.deepEqual(licenseDecision('CC-BY-SA'), { licenseClass: 'open', allowed: true });
assert.deepEqual(licenseDecision('CC-BY-NC'), { licenseClass: 'nc', allowed: true });
assert.deepEqual(licenseDecision('All Rights Reserved'), { licenseClass: 'unknown', allowed: false });
assert.deepEqual(licenseDecision(''), { licenseClass: 'unknown', allowed: false });

console.log('Sefaria version-rights audit helpers: 10 checks passed');
