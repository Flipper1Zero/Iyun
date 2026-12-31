// Lieberman's edition of the Tosefta: its notes are on its own text, not on the tractate of the Gemara they name and not on the Vilna Tosefta, which is divided otherwise
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { baseOf } from '../../scripts/lib/commentary-base.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
let n = 0;
const ok = (name, value, detail = '') => { assert.ok(value, name + ': ' + detail); n++; console.log('  ✓ ' + name); };
ok('the notes are on Lieberman\'s text', baseOf('Brief Commentary on Yevamot') === 'Tosefta Yevamot (Lieberman)' && baseOf('Masoret HaTosefta on Yoma') === 'Tosefta Yoma (Lieberman)');
const win = {};
for (const f of ['catalog.js', 'catalog-directories.js']) vm.runInNewContext(fs.readFileSync(path.join(root, 'src/js', f), 'utf8'), { window: win });
const shelf = win.IYUN_CATALOG.Tosefta.find((g) => g.group === 'Lieberman edition').books.map((x) => 'Tosefta ' + x);
const notes = ['Brief Commentary', 'Masoret HaTosefta'].flatMap((f) => win.IYUN_DIRECTORIES['Commentaries|Tosefta|' + f]);
ok('33 tractates, each with two sets of notes', shelf.length === 33 && notes.length === 66 && notes.every((t) => shelf.includes(baseOf(t))));
ok('the names say Tosefta', notes.every((t) => / on Tosefta /.test(win.IYUN_DISPLAY.title(t))) && win.IYUN_DISPLAY.title('Tosefta Berakhot (Lieberman)') === 'Tosefta Berachos (Lieberman)', win.IYUN_DISPLAY.title(notes[0]));
const file = path.join(root, 'texts/names.json');
if (fs.existsSync(file)) {
  const names = JSON.parse(fs.readFileSync(file, 'utf8'));
  const book = (t) => JSON.parse(fs.readFileSync(path.join(root, 'texts/b', names.books[t] + '.json'), 'utf8'));
  const missing = [...shelf, ...notes].filter((t) => !names.books[t]);
  ok('all 99 are in the library', !missing.length, missing.join(', '));
  const astray = Object.entries(names.commentaries).filter(([base, list]) => list.some((t) => notes.includes(t) && baseOf(t) !== base));
  ok('the notes are offered beside Lieberman\'s text only', !astray.length && notes.every((t) => names.commentaries[baseOf(t)].includes(t)), astray.map((x) => x[0]).join(', '));
  const wrong = [...shelf, ...notes].filter((t) => { const v = book(t).heV; return v?.license !== 'CC-BY' || !/codex Vienna/.test(v.title); });
  ok('every edition is Lieberman\'s, CC-BY in its own file', !wrong.length, wrong.map((t) => t + ' ' + JSON.stringify(book(t).heV)).join(', '));
  // the words a note opens with stand in the halacha it is on
  const plain = (s) => String(s || '').replace(/[^א-ת '"]/g, '').replace(/\s+/g, ' ').trim();
  let found = 0, all = 0, nowhere = 0;
  const moved = [];
  for (const t of notes) {
    const text = book(baseOf(t)).he;
    book(t).he.forEach((chapter, c) => { const at = {}; (chapter || []).forEach((halacha, h) => [halacha].flat(3).filter(Boolean).forEach((note) => {
      const here = text[c]?.[h];
      if (!here) return nowhere++;
      const lead = plain(note.split('.')[0]).split(' ').filter((w) => !w.startsWith('וכו')).slice(0, 2).join(' ');
      if (!lead) return;
      all++;
      if (plain(here).includes(lead)) found++;
      for (let k = -6; k <= 8; k++) at[k] = (at[k] || 0) + plain(text[c][h + k]).includes(lead);
    }));
    // the total hides a chapter whose notes are all one halacha off
    if (Object.values(at).some((x) => x > at[0])) moved.push(t + ' ' + (c + 1) + ' ' + JSON.stringify(at));
    });
  }
  ok('no note is on a halacha the text does not have', nowhere === 0, String(nowhere));
  ok('the opening words are in the halacha, ' + found + ' of ' + all, all > 12000 && found / all > 0.97);
  ok('no chapter fits better when its notes are moved', !moved.length, moved.join('\n'));
  ok('no number is left at the head of the English', !shelf.some((t) => JSON.stringify(book(t).en || '').match(/"\d+:\d+ /)));
} else console.log('  (the library is not built, only the lists were checked)');
console.log('\nall ' + n + ' passed');
