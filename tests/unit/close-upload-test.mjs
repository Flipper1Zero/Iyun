// the deploy has to take the upload key off the worker and prove it, these run closeUpload w/ a fake wrangler, route and clock
import assert from 'node:assert/strict';
import { closeUpload } from '../../scripts/release/close-upload.mjs';

const KEY = 'k'.repeat(64);
const base = 'https://example.test';
function setup({ list = ['[{"name":"OTHER","type":"secret_text"}]'], del = [0], statuses = [404] } = {}) {
  const log = [], commands = [], fetched = [];
  let t = 0, d = 0, l = 0, f = 0;
  return {
    log, commands, fetched,
    opts: {
      base, key: KEY,
      log: (m) => log.push(m),
      now: () => t,
      sleep: async (ms) => { t += ms; },
      run: (args) => {
        commands.push(args.join(' '));
        if (args[1] === 'delete') return { status: del[Math.min(d++, del.length - 1)], out: '' };
        const item = list[Math.min(l++, list.length - 1)];
        return item === null ? { status: 1, out: 'boom' } : { status: 0, out: item };
      },
      fetcher: async (url, init) => {
        fetched.push({ url, auth: init.headers.authorization });
        const next = statuses[Math.min(f++, statuses.length - 1)];
        if (next === 'throw') throw new TypeError('fetch failed');
        return { status: next };
      },
    },
  };
}

{
  const s = setup();
  await closeUpload(s.opts);
  assert.equal(s.commands.filter((c) => c === 'secret delete UPLOAD_KEY').length, 1);
  assert.equal(s.fetched.length, 5, 'refused 5 times in a row');
  assert.equal(s.fetched[0].auth, 'Bearer ' + KEY);
  assert.ok(!s.log.join('\n').includes(KEY), 'the key is never logged');
}
// a failed delete is not the end if the list no longer shows the secret
{
  const s = setup({ del: [1, 0] });
  await closeUpload(s.opts);
}
// the secret is still there after every try, so the deploy fails and the route isnt even tested
for (const shown of ['[{"name":"UPLOAD_KEY","type":"secret_text"}]', 'UPLOAD_KEY  secret_text', '- UPLOAD_KEY']) {
  const s = setup({ list: [shown] });
  await assert.rejects(closeUpload(s.opts), /still set/, shown);
  assert.equal(s.commands.filter((c) => c === 'secret delete UPLOAD_KEY').length, 3);
  assert.equal(s.fetched.length, 0);
}
// a secret that only starts with the same name is another secret
{
  const s = setup({ list: ['["UPLOAD_KEY_OLD","MY_UPLOAD_KEY"]'] });
  await closeUpload(s.opts);
}
// a list that cant be read proves nothing, but one bad read followed by a good one is fine
{
  await assert.rejects(closeUpload(setup({ list: [null] }).opts), /Could not list/);
  await closeUpload(setup({ list: [null, '[]'] }).opts);
}
// the key still works on some instances, flapping back and forth, it only counts as closed after 5 refusals in a row
{
  const s = setup({ statuses: [404, 404, 200, 404, 404, 404, 404, 404] });
  await closeUpload(s.opts);
  assert.equal(s.fetched.length, 8);
}
// a connection error isnt a refusal, and a key that keeps working fails the deploy at the deadline
{
  const s = setup({ statuses: ['throw', 404, 404, 404, 404, 404] });
  await closeUpload(s.opts);
  assert.equal(s.fetched.length, 6);
  const open = setup({ statuses: [200] });
  await assert.rejects(closeUpload({ ...open.opts, settleMs: 20000 }), /still accepted/);
  assert.ok(open.fetched.length <= 11);
}
// no key kept (the open step failed early) still checks the secret list, just not the route
{
  const s = setup();
  await closeUpload({ ...s.opts, key: '' });
  assert.equal(s.fetched.length, 0);
  assert.ok(s.commands.includes('secret list'));
}
console.log('Upload close checks passed');
