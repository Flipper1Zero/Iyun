import assert from 'node:assert/strict';
import { csvEscape, licenseDecision, parseCsv, parseVersionMetadata, normalizeTitle } from '../../scripts/research/audit-sefaria-versions.mjs';

assert.deepEqual(parseCsv('a,b\n1,"two, too"\n3,"say ""hi"""\n'), [
  ['a', 'b'], ['1', 'two, too'], ['3', 'say "hi"'],
]);
assert.equal(csvEscape('plain'), 'plain');
assert.equal(csvEscape('a,b'), '"a,b"');
assert.equal(csvEscape('say "hi"'), '"say ""hi"""');
assert.equal(normalizeTitle('Chayyei Adam'), 'chayyeiadam');
assert.deepEqual(parseVersionMetadata('{"license":"CC-BY-NC","versionTitle":"Edition A","versionSource":"https://example.org","language":"he","isPrimary":true,"priority":3}'), {
  license: 'CC-BY-NC', versionTitle: 'Edition A', versionSource: 'https://example.org',
  language: 'he', isPrimary: true, priority: 3,
});
assert.deepEqual(licenseDecision('Public Domain'), { licenseClass: 'open', allowed: true });
assert.deepEqual(licenseDecision('CC-BY-SA'), { licenseClass: 'open', allowed: true });
assert.deepEqual(licenseDecision('CC-BY-NC'), { licenseClass: 'nc', allowed: true });
assert.deepEqual(licenseDecision('All Rights Reserved'), { licenseClass: 'unknown', allowed: false });
assert.deepEqual(licenseDecision(''), { licenseClass: 'unknown', allowed: false });

console.log('Sefaria version-rights audit helpers: 12 checks passed');
