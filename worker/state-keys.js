'use strict';

// the browser keeps these keys on this device, the server must refuse them too, b/c an old or faulty client could otherwise upload them and another device would pull them into live storage
const LOCAL_ONLY = new Set([
  'iyun.golem.v1',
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
  'iyun.bechina.v1',
  'iyun.workspace.flow.v1',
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

module.exports = { isSyncKey };
