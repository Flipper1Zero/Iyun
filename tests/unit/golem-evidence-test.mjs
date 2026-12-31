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
// every usable field exercises the exact lookup and the reference checker's displayed line offsets
globalThis.IYUN_DAF_SEARCH = require('../../src/js/daf-search.js');
const R = require('../../src/js/refcheck.js');
let probes = 0, sections = 0, skipped = 0, empty = 0, hits = 0;
for (const d of pages) {
  for (const layer of ['mishnah', 'gemara', 'rashi', 'tosafot']) {
    const data = d[layer];
    const fields = Array.isArray(data)
      ? data.flatMap((item, i) => ['dh', 'text'].map((key) => [layer + '[' + i + '].' + key, item[key]]))
      : [[layer, data]];
    const available = new Map(fields);
    let checked = false;
    for (const [field, text] of fields) {
      const pair = text?.match(/(?:^| )([א-ת]+ [א-ת]+)(?= |$)/u)?.[1];
      if (!pair) {
        if (text) skipped++; else empty++;
        continue;
      }
      const match = R.checkSection({ he: [text] }, 1, pair);
      assert.equal(match.status, 'exact');
      assert.equal(match.firstLine, 1);
      assert.equal(match.lastLine, 1);
      assert.ok(match.startInLine >= 0 && match.endInLine <= text.length);
      assert.deepEqual(R.words(text.slice(match.startInLine, match.endInLine)), R.words(pair));
      sections++;
      const r = E.retrieve(pages, d.id, layer, pair);
      assert.equal(r.status, 'found', d.id + ' ' + field);
      for (const hit of r.hits) {
        hits++;
        assert.equal(hit.daf, d.id);
        assert.equal(hit.quote, pair);
        assert.equal(hit.quote, available.get(hit.field).slice(hit.start, hit.end));
      }
      checked = true;
    }
    if (checked) probes++;
  }
}
assert.ok(probes >= 300);
assert.ok(sections >= 6000 && hits >= sections);
console.log({ sections, hits, fieldsWithoutPair: skipped, empty });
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
// the index in the data starts at zero, the comment shown to a reader starts at one
assert.equal(E.place('rashi[3].text'), 'Rashi, comment 4');
assert.equal(E.place('tosafot[0].dh'), 'Tosafot, comment 1, opening words');
assert.equal(E.place('mishnah'), 'Mishnah');
assert.equal(E.place('gemara'), 'Gemara');
console.log(probes + ' bundled page and layer checks, source pin, limits and abstentions passed');
