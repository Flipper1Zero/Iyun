import assert from 'node:assert/strict';
import { expandCollectionChildren, getUnavailableReason } from '../../scripts/lib/collection-children.mjs';

const names = {
  Parent: { collection: true, children: ['Child One', 'Child Two', 'Existing Child'] },
  'Existing Child': { title: 'Canonical Existing Child', ref: 'Canonical Existing Child' },
};
const queries = [{ cat: 'Commentaries', group: 'Tanach', name: 'Parent', q: 'Parent' }];
const children = expandCollectionChildren(names, queries);
assert.equal(children.length, 3);
assert.deepEqual(children.map((x) => x.q), ['Child One', 'Child Two', 'Existing Child']);
assert.deepEqual(names['Child One'], { title: 'Child One', ref: 'Child One' });
assert.deepEqual(names['Child Two'], { title: 'Child Two', ref: 'Child Two' });
assert.deepEqual(names['Existing Child'], { title: 'Canonical Existing Child', ref: 'Canonical Existing Child' });

const missing = { Parent: { collection: true, children: ['Previously Missing'] }, 'Previously Missing': { missing: true } };
const expanded = expandCollectionChildren(missing, [{ cat: 'X', group: 'Y', name: 'Parent', q: 'Parent' }]);
assert.deepEqual(missing['Previously Missing'], { title: 'Previously Missing', ref: 'Previously Missing' });
assert.equal(expanded[0].cat, 'X');
assert.equal(expanded[0].group, 'Y');

assert.equal(getUnavailableReason({ lookup: null, built: {} }), 'not-in-dataset');
assert.equal(getUnavailableReason({ lookup: { collection: true }, built: {}, children: [] }), 'no-volumes-in-dataset');
assert.equal(getUnavailableReason({ lookup: { title: 'Held' }, built: {}, skipReason: 'no rights-cleared Hebrew edition' }), 'rights-hold');
assert.equal(getUnavailableReason({ lookup: { title: 'No Hebrew' }, built: {}, skipReason: 'no Hebrew edition in source' }), 'no-hebrew-edition');
assert.equal(getUnavailableReason({ lookup: { title: 'Missing' }, built: {} }), 'no-text-in-dataset');
assert.equal(getUnavailableReason({ lookup: { title: 'Present' }, built: { Present: 'present-file' } }), null);

console.log('collection child name-resolution checks: 14 passed');
