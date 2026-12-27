// notes and argument maps as W3C Web Annotations: the rules of the model that a reader of the file depends on, run: node tests/unit/open-export-test.mjs
import fs from 'fs';
import { createRequire } from 'module';
const E = createRequire(import.meta.url)('../../src/js/open-export.js');
let n = 0,
  bad = 0;
const ok = (name, c, d = '') => {
  n++;
  console.log((c ? '  ✓ ' : '  ✗ ') + name + (c ? '' : ' :: ' + d));
  if (!c) bad++;
};
const iri = (v) => typeof v === 'string' && /^https?:\/\/[^\s"<>\\^`{|}]+$/.test(v);
const notes = [
  { key: 'iyun.daf.notes#2a', label: 'Berachos 2a', kind: 'Note', text: 'why "from when"?', href: 'gemara.html?tractate=Berakhot&daf=2a', folder: 'Shas', tags: ['shema', 'Shas'] },
  { key: 'iyun.daf.pnotes.v1#x y', label: 'Berachos 2a: מֵאֵימָתַי', title: 'Berachos 2a', text: 'time', quote: 'מֵאֵימָתַי קוֹרִין', href: 'gemara.html?tractate=Berakhot&daf=2a', created: 1700000000000, updated: 1700000001000 },
];
const maps = [{ ref: 'daf:Berakhot:2a', title: 'Berakhot 2a', href: 'gemara.html?tractate=Berakhot&daf=2a', outline: '- question\n  - answer' }];
const page = JSON.parse(JSON.stringify(E.page(notes, maps, 'https://example.org/notes.html?x=1#y', 5)));
ok('it is an annotation page in the W3C context', page['@context'] === 'http://www.w3.org/ns/anno.jsonld' && page.type === 'AnnotationPage' && iri(page.id) && page.items.length === 3);
ok('every annotation has one address of its own, a type and a target', new Set(page.items.map((a) => a.id)).size === 3 && page.items.every((a) => a.type === 'Annotation' && iri(a.id) && iri((a.target.source || a.target).id)), JSON.stringify(page.items.map((a) => a.id)));
ok('bodies are plain text', page.items.every((a) => a.body.every((b) => b.type === 'TextualBody' && typeof b.value === 'string' && b.format === 'text/plain')));
const [plain, phrase, map] = page.items;
ok('the folder and tags are tags, each once', plain.body.filter((b) => b.purpose === 'tagging').map((b) => b.value).join() === 'Shas,shema');
ok('a note without a time makes none up', !('created' in plain) && !('modified' in plain));
ok('a phrase note points at its words', phrase.target.type === 'SpecificResource' && phrase.target.selector.type === 'TextQuoteSelector' && phrase.target.selector.exact === notes[1].quote);
ok('quoted words carry their source and licence', phrase.target.source['dc:source'] === E.GEMARA && phrase.target.source['dc:rights'] === E.GEMARA_RIGHTS);
ok('a note that quotes nothing claims no licence', !plain.target['dc:rights']);
ok('times are ISO', phrase.created === '2023-11-14T22:13:20.000Z' && phrase.modified === '2023-11-14T22:13:21.000Z');
ok('a map is its outline', map.motivation === 'describing' && map.body[0].value === maps[0].outline);
// the credit is a constant b/c the notes page does not load the texts, so it has to stay true for all of them
const dir = new URL('../../texts/daf/', import.meta.url);
if (fs.existsSync(dir)) {
  const other = fs.readdirSync(dir).filter((f) => {
    const s = fs.readFileSync(new URL(f, dir), 'utf8').slice(0, 1500);
    return !/"gemara":"Vilna Talmud \(public domain\), digitized on Hebrew Wikisource \(CC-BY-SA\), via the open Sefaria-Export dataset"/.test(s);
  });
  ok('every tractate carries the credit the export states', other.length === 0, other.join());
}
console.log(bad ? bad + ' of ' + n + ' checks failed' : 'All ' + n + ' checks passed');
process.exit(bad ? 1 : 0);
