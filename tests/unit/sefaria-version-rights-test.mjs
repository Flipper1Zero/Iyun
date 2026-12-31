import assert from 'node:assert/strict';
import { csvEscape, licenseDecision, parseCsv, parseVersionMetadata, normalizeTitle, selectVersionEntries } from '../../scripts/research/audit-sefaria-versions.mjs';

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

const entries=[
  {title:'Work A',language:'Hebrew',versionTitle:'Edition',json_url:'fixture'},
  {title:'Work-A',language:'Hebrew',versionTitle:'Other',json_url:'fixture'},
  {title:'Work A',language:'Hebrew',versionTitle:'merged',json_url:'fixture'},
  {title:'Work A',language:'Hebrew',versionTitle:'Arabic [ar]',json_url:'fixture'},
  {title:'Work A',language:'English',versionTitle:'Translation',json_url:'fixture'},
];
assert.deepEqual(selectVersionEntries(entries,'Work A',true),[entries[0]]);
assert.deepEqual(selectVersionEntries(entries,'Work A'),[entries[0],entries[2],entries[4]]);
assert.deepEqual(selectVersionEntries(entries,'Work a',true),[]);
