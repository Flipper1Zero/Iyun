'use strict';

// the browser keeps these keys on this device, the server must refuse them too, b/c an old or faulty client could otherwise upload them and another device would pull them into live storage
const LOCAL_ONLY = new Set([
  'iyun.golem.v1',
  'iyun.sets.v1',
  'iyun.recent.clearedAt',
  'iyun.words.v1',
  'iyun.verbs.score.v1',
  'iyun.plans.v1',
  'iyun.chiddush.v1',
  'iyun.tests.v1',
  'iyun.worksheets.v1',
  'iyun.lessons.v1',
  'iyun.journal.v1',
  'iyun.board.v1',
  'iyun.board.sources.v1',
  'iyun.boards.v1',
  'iyun.bechina.v1',
  'iyun.workspace.flow.v1',
  'iyun.notesync.v1',
  'iyun.clashes.v1',
  'iyun.localProfile',
  'iyun.zmanim.place',
  'iyun.calendar.region',
  'iyun.zmanim.candleMinutes',
]);

function isSyncKey(key) {
  return (
    typeof key === 'string' &&
    key.startsWith('iyun.') &&
    key.length > 5 &&
    key.length <= 150 &&
    !/[\x00-\x1f]/.test(key) &&
    key !== 'iyun.stash' &&
    !key.startsWith('iyun.stash.') &&
    key !== 'iyun.cloud' &&
    !key.startsWith('iyun.cloud.') &&
    !LOCAL_ONLY.has(key)
  );
}

// one account's synced data has a ceiling so a script cannot fill the database through one sign-in, these sit far above what a reader keeps in a browser (localstorage holds about 5 mb) so ordinary use never meets them
const MAX_KEYS = 1000,
  MAX_BYTES = 10 * 1024 * 1024,
  // saves per account in ten minutes, a first sync uploads each key once so this leaves room for a full browser
  MAX_SAVES = 1200,
  SAVE_WINDOW = 600e3,
  // published sheets per account, as many as the author's own list shows
  MAX_SHEETS = 200,
  SHEETS_FULL = 'You have ' + MAX_SHEETS + ' published sheets, which is the most an account can keep. Delete one, then publish this one.';

// usage is the account's other keys (count and stored length, the key being saved left out), returns an error message when the save would go over, else null
function overQuota(usage, valueLength, maxKeys = MAX_KEYS, maxBytes = MAX_BYTES) {
  if ((usage.n || 0) + 1 > maxKeys) return 'Your synced data has too many items. Clear some notes or study lists and try again.';
  if ((usage.bytes || 0) + valueLength > maxBytes) return 'Your synced data is full. Clear some notes or study lists and try again.';
  return null;
}

module.exports = { isSyncKey, overQuota, MAX_KEYS, MAX_BYTES, MAX_SAVES, SAVE_WINDOW, MAX_SHEETS, SHEETS_FULL };
