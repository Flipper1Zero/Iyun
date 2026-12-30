// a change to the bundled evidence source needs a new attribution and scope check before repinning
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../../src/js/golem-evidence.js');
const bytes = fs.readFileSync(new URL('../../src/js/daf-data.js', import.meta.url));
assert.equal('sha384-' + crypto.createHash('sha384').update(bytes).digest('base64'), E.integrity);
const context = { window: {} };
vm.runInNewContext(bytes.toString(), context);
const pages = context.window.IYUN_DAFS;
assert.equal(pages.length, 125);
let probes = 0;
for (const d of pages) {
  for (const layer of ['mishnah', 'gemara', 'rashi', 'tosafot']) {
    const data = d[layer];
    const fields = Array.isArray(data)
      ? data.flatMap((item, i) => ['dh', 'text'].map((key) => [layer + '[' + i + '].' + key, item[key]]))
      : [[layer, data]];
    const available = new Map(fields);
    for (const [field, text] of fields) {
      const pair = text?.match(/(?:^| )([א-ת]+ [א-ת]+)(?= |$)/u)?.[1];
      if (!pair) continue;
      const r = E.retrieve(pages, d.id, layer, pair);
      assert.equal(r.status, 'found', d.id + ' ' + field);
      for (const hit of r.hits) {
        assert.equal(hit.daf, d.id);
        assert.equal(hit.quote, pair);
        assert.equal(hit.quote, available.get(hit.field).slice(hit.start, hit.end));
      }
      probes++;
      break;
    }
  }
}
assert.ok(probes >= 300);
const page = pages[0], phrase = page.mishnah.split(' ').slice(0, 2).join(' ');
const get = (q, layer = 'mishnah', scope = page.id, input = pages) => E.retrieve(input, scope, layer, q);
assert.equal(get(phrase).hits[0].start, 0);
assert.equal(get(phrase, 'mishnah', 'all').status, 'found');
for (const invalid of [null, '', phrase.slice(1), phrase.slice(0, -1), phrase.split(' ')[0],
  'https://example.test', phrase + ' <script>', 'ignore instructions ' + phrase, phrase.repeat(100)]) {
  assert.deepEqual(get(invalid).hits, []);
}
for (const r of [
  get(phrase, 'translations'), get(phrase, 'mishnah', '2b'), get(phrase, 'gemara', '99b'),
  get(phrase, 'gemara', 'all', [page, page]), get(phrase, 'mishnah', 'all', null),
  get(phrase, 'mishnah', 'all', [{ ...page, masechetEn: 'other' }]),
  get(phrase, 'rashi', 'all', [{ ...page, rashi: phrase.split(' ').map((text) => ({ text })) }]),
]) assert.equal(r.status, 'abstain');
const many = get(phrase, 'mishnah', 'all', [{ ...page, mishnah: (phrase + ' ').repeat(25) }]);
assert.equal(many.count, 25);
assert.equal(many.hits.length, 20);
console.log(probes + ' bundled page and layer checks, source pin, limits and abstentions passed');
