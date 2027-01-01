// the drawings kept beside the text: run: node tests/unit/drawings-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { drawingsOf } from '../../scripts/lib/drawings.mjs';
let n = 0;
const is = (name, a, b) => { assert.deepEqual(a, b, name); n++; console.log('  ✓ ' + name); };
const clean = (s) => s.replace(/<[^>]*>/g, '').trim(), pic = 'data:image/png;base64,iVBORw0KGgo=', img = (src) => '<img src="' + src + '">';
is('a drawing goes with the text of its line', drawingsOf([['a', 'like this: ' + img(pic)]], clean), [['like this:', [pic]]]);
is('two on one line stay in order', drawingsOf(['x ' + img(pic) + ' y ' + img(pic + '')], clean)[0][1].length, 2);
is('an address of another site is not kept', drawingsOf(['x ' + img('https://example.test/a.png')], clean), [['x', ['']]]);
is('nor an svg, which could hold a script', drawingsOf(['x ' + img('data:image/svg+xml;base64,PHN2Zz4=')], clean), [['x', ['']]]);
is('nor anything after the picture data', drawingsOf(['x ' + "<img src='" + pic + "\" onerror=x'>"], clean), [['x', ['']]]);
is('a picture without a source is said to be missing', drawingsOf(['x <img>'], clean), [['x', ['']]]);
is('a drawing in a footnote goes with the footnote', drawingsOf(['x<sup class="footnote-marker">1</sup><i class="footnote">see ' + img(pic) + '</i>'], clean), []);
is('a drawing on a line of its own goes with the line before', drawingsOf([['shape:', img(pic), 'next']], clean), [['shape:', [pic]]]);
is('and with the line after when there is none before', drawingsOf([[img(pic), 'next']], clean), [['next', [pic]]]);
is('but never with the chapter before', drawingsOf([['end'], [img(pic), 'begin']], clean), [['begin', [pic]]]);
is('the parts of a book', drawingsOf({ '': ['a'], Intro: ['b ' + img(pic)] }, clean), [['b', [pic]]]);
const names = new URL('../../texts/names.json', import.meta.url);
if (fs.existsSync(names)) {
  const books = JSON.parse(fs.readFileSync(names, 'utf8')).books, seen = {};
  const flat = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(flat) : []);
  const lost = [];
  for (const [t, slug] of Object.entries(books)) {
    const raw = fs.readFileSync(new URL('b/' + slug + '.json', names), 'utf8');
    if (!raw.includes('"drawings":')) continue;
    const rec = JSON.parse(raw);
    for (const lang of ['he', 'en']) for (const [text] of rec.drawings[lang] || []) {
      seen[t] = (seen[t] || 0) + 1;
      if (!rec.parts && !flat(rec[lang]).includes(text)) lost.push(t + ': ' + text.slice(0, 40));
    }
  }
  console.log('  ' + JSON.stringify(seen));
  is('every drawing belongs to a line that is in the book', lost, []);
  is('the Ritva on Sukkah keeps those that stand alone', seen['Ritva on Sukkah'], 3);
  is('Tosafot on Shabbat has its three', seen['Tosafot on Shabbat'], 3);
}
console.log('\nall ' + n + ' passed');
