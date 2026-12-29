import assert from 'node:assert/strict';
import {
  chooseHebrewCandidate,
  isReusableLicense,
  licenseClass,
  mergedSourcesReusable,
} from '../../scripts/lib/version-selection.mjs';

assert.equal(licenseClass('Public Domain'), 'open');
assert.equal(licenseClass('CC-BY-SA'), 'open');
assert.equal(licenseClass('CC-BY-NC'), 'nc');
assert.equal(licenseClass(''), 'unknown');
assert.equal(isReusableLicense('All Rights Reserved'), false);
assert.equal(isReusableLicense('CC-BY-NC'), true);

const candidates = [
  { json_url: 'unknown', versionTitle: 'First in export' },
  { json_url: 'nc', versionTitle: 'Noncommercial primary' },
  { json_url: 'open', versionTitle: 'Open primary' },
  { json_url: 'open-secondary', versionTitle: 'Open secondary' },
];
const metadata = {
  unknown: { license: '', isPrimary: true },
  nc: { license: 'CC-BY-NC', isPrimary: true },
  open: { license: 'CC-BY-SA', isPrimary: true },
  'open-secondary': { license: 'CC0', isPrimary: false },
};
assert.equal(chooseHebrewCandidate(candidates, metadata), candidates[2]);
assert.equal(chooseHebrewCandidate(candidates.slice(0, 1), metadata), null);
assert.equal(mergedSourcesReusable([{ license: 'CC-BY' }, { license: 'CC-BY-NC' }]), true);
assert.equal(mergedSourcesReusable([{ license: 'CC-BY' }, { license: '' }]), false);
assert.equal(mergedSourcesReusable([]), false);

console.log('Hebrew edition selection checks: 11 passed');
