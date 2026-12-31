// the license of a part of a merged text is found although the index leaves characters out of its name, and never guessed, run: node tests/unit/edition-lookup-test.mjs
import assert from 'node:assert/strict';
import { findEdition, statedLicense } from '../../scripts/lib/edition-lookup.mjs';
import { classify } from '../../scripts/lib/rights-lib.mjs';
const e = (versionTitle) => ({ versionTitle });
const printed = 'Maginei Eretz: Shulchan Aruch Orach Chaim, Lemberg, 1893';
const indexed = e('Maginei Eretz Shulchan Aruch Orach Chaim, Lemberg, 1893');
assert.equal(findEdition([e('merged'), indexed], printed), indexed, 'a dropped colon');
assert.equal(findEdition([e('Tur Vilna'), e('Tur: Vilna')], 'Tur: Vilna').versionTitle, 'Tur: Vilna', 'the exact name wins');
assert.equal(findEdition([e('Tur, Vilna'), e('Tur Vilna')], 'Tur: Vilna'), null, 'two that differ only in punctuation');
assert.equal(findEdition([e('Tur Vilna, 1923')], 'Tur: Vilna, 1924'), null, 'another year is another edition');
assert.equal(findEdition([e('ביאור הגרא על אורח חיים')], 'ביאור הגר"א על אורח חיים').versionTitle, 'ביאור הגרא על אורח חיים', 'a dropped gershayim');
assert.equal(findEdition([e('--')], '::'), null, 'a name with no letters');
assert.equal(statedLicense(printed, indexed, { versionTitle: printed, license: ' Public Domain ' }), 'Public Domain');
assert.equal(statedLicense(printed, indexed, { versionTitle: 'Another edition', license: 'Public Domain' }), '', 'the file of another edition');
assert.equal(statedLicense(printed, indexed, { license: 'Public Domain' }), '', 'a file that does not say which edition it is');
assert.equal(statedLicense(printed, null, { versionTitle: printed, license: 'Public Domain' }), '', 'no entry');
for (const meta of [{}, null, { versionTitle: printed }, { versionTitle: printed, license: 'unknown' }])
  assert.equal(classify(statedLicense(printed, indexed, meta)), 'unknown', 'no stated license stays held');
console.log('Edition lookup: 14 checks passed');
