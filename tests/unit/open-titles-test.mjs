// the menus and search of the public build list only titles that open (V4-118), run: node tests/unit/open-titles-test.mjs
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { withoutClosed } from '../../scripts/lib/open-titles.mjs';
const catalog = `window.IYUN_CATALOG = {
  "Tanach": [
    {
      "group": "Neviim",
      "books": [
        "Tzefaniah",
        "Chaggai"
      ]
    }
  ],
  "Halacha": [
    {
      "group": "Popular",
      "books": [
        "Shulchan Arukh",
        "Tur",
        "Dead Folder"
      ]
    },
    {
      "group": "Rishonim",
      "books": [
        "Tur"
      ]
    }
  ]
};
window.IYUN_CATALOG["Talmud Yerushalmi"] = [
  {group:"Zeraim",books:["Peah","Demai"]},
  {group:"Taharot",books:["Niddah"]}
];
`;
const directories = 'window.IYUN_DIRECTORIES = ' + JSON.stringify({
  'Halacha|Popular|Shulchan Arukh': ['Orach Chayim', 'Choshen Mishpat'],
  'Halacha|Popular|Tur': ['Tur Text'],
}) + ';';
const names = {
  names: {
    Zephaniah: { title: 'Zephaniah' }, Chaggai: { title: 'Haggai' }, 'Shulchan Arukh': { collection: true },
    'Dead Folder': { collection: true, children: [] },
  },
  books: { Zephaniah: 'z', Haggai: 'h', 'Choshen Mishpat': 'c', Tur: 't', 'Jerusalem Talmud Peah': 'p' },
  unavailable: { 'Halacha|Popular|Dead Folder': 'no-volumes-in-dataset' },
};
const r = withoutClosed(catalog, directories, names);
const read = (t, n) => {
  const w = {};
  vm.runInNewContext(t, { window: w });
  return JSON.parse(JSON.stringify(w[n]));
};
const cat = read(r.catalog, 'IYUN_CATALOG'),
  dir = read(r.directories, 'IYUN_DIRECTORIES');
assert.deepEqual(cat.Tanach[0].books, ['Tzefaniah', 'Chaggai'], 'books the library knows by another name stay');
assert.deepEqual(cat.Halacha[0].books, ['Shulchan Arukh', 'Tur'], 'an entry that opens nothing goes');
assert.deepEqual(dir['Halacha|Popular|Shulchan Arukh'], ['Choshen Mishpat'], 'a folder keeps only the volumes that open');
assert.equal(dir['Halacha|Popular|Tur'], undefined, 'an empty folder goes, the book of the same name still opens');
assert.deepEqual(cat['Talmud Yerushalmi'].map((g) => g.books), [['Peah'], []], 'the groups written on one line are cleared too');
assert.deepEqual([r.closed, r.volumes], [['Halacha|Popular|Dead Folder', 'Talmud Yerushalmi|Zeraim|Demai', 'Talmud Yerushalmi|Taharot|Niddah'], 2]);
assert.throws(() => withoutClosed(catalog.replace(/^ {8}/gm, '\t'), directories, names), /unavailable titles/, 'a catalog written another way stops the build');
console.log('open-titles: ok');
