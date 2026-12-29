import assert from 'node:assert/strict';
import {
  chooseClearedHebrewVersion,
  isClearedHebrewLicense,
  mergedHebrewEditionIsCleared,
} from '../../scripts/lib/edition-selection.mjs';

assert.equal(isClearedHebrewLicense('Public Domain'), true);
assert.equal(isClearedHebrewLicense('CC-BY'), true);
assert.equal(isClearedHebrewLicense('CC-BY-SA'), true);
assert.equal(isClearedHebrewLicense('CC-BY-NC'), true);
assert.equal(isClearedHebrewLicense('unknown'), false);
assert.equal(isClearedHebrewLicense(''), false);
assert.equal(mergedHebrewEditionIsCleared([{ license: 'Public Domain' }, { license: 'CC-BY-NC' }]), true);
assert.equal(mergedHebrewEditionIsCleared([{ license: 'Public Domain' }, { license: '' }]), false);
assert.equal(mergedHebrewEditionIsCleared([], 'Public Domain'), true);
assert.equal(mergedHebrewEditionIsCleared([], 'unknown'), false);

const candidates = [
  { json_url: 'unknown', versionTitle: 'Unknown first' },
  { json_url: 'nc', versionTitle: 'NC second', },
  { json_url: 'open', versionTitle: 'Open third' },
  { json_url: 'primary', versionTitle: 'Primary open fourth' },
];
const metadata = new Map([
  ['unknown', { license: 'unknown' }],
  ['nc', { license: 'CC-BY-NC', isPrimary: true }],
  ['open', { license: 'Public Domain' }],
  ['primary', { license: 'CC-BY', isPrimary: true }],
]);
const selected = chooseClearedHebrewVersion(candidates, metadata);
assert.equal(selected.entry.versionTitle, 'Primary open fourth');
assert.equal(selected.kind, 'open');

console.log('Hebrew edition selection: 11 checks passed');
