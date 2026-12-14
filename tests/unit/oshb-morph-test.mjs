// checks oshb-morph.js against the examples in the open scriptures table of morphology codes, and that unknown letters are reported
import { createRequire } from 'module';
const M = createRequire(import.meta.url)('../../src/js/oshb-morph.js');
let n = 0,
  bad = 0;
function ok(name, cond, detail = '') {
  n++;
  if (!cond) {
    bad++;
    console.log('FAIL', name, detail);
  }
}
const say = (t) => (M.decode(t) || {}).text;
// the project's own example verse, genesis 1:1
ok(
  'preposition prefix and a feminine noun',
  say('HR/Ncfsa') === 'preposition + noun, feminine, singular, absolute',
  say('HR/Ncfsa')
);
ok(
  'qal perfect',
  say('HVqp3ms') === 'verb, qal, perfect, third person, masculine, singular',
  say('HVqp3ms')
);
ok('masculine plural noun', say('HNcmpa') === 'noun, masculine, plural, absolute', say('HNcmpa'));
ok('direct object marker', say('HTo') === 'direct object marker', say('HTd'));
ok(
  'the article before a noun',
  say('HTd/Ncmpa') === 'the (definite article) + noun, masculine, plural, absolute',
  say('HTd/Ncmpa')
);
ok(
  'conjunction before the object marker',
  say('HC/To') === 'conjunction + direct object marker',
  say('HC/To')
);
// verbs
ok('wayyiqtol', /imperfect with “and” \(wayyiqtol\)/.test(say('HVqw3ms')));
ok('hiphil stem', /^verb, hiphil/.test(say('HVhw3ms')));
ok('niphal stem', /^verb, niphal/.test(say('HVNp3ms')));
ok(
  'a participle has no person but has a state',
  say('HVqrmsa') === 'verb, qal, active participle, masculine, singular, absolute',
  say('HVqrmsa')
);
ok(
  'an infinitive construct has no person',
  say('HVqc') === 'verb, qal, infinitive construct',
  say('HVqc')
);
ok(
  'placeholder x is skipped',
  say('HVqixfs') === 'verb, qal, imperfect, feminine, singular',
  say('HVqixfs')
);
// the same stem letter means a different stem in aramaic
ok('Aramaic peal', M.decode('AVqp3ms').lang === 'Aramaic' && /^verb, peal/.test(say('AVqp3ms')));
ok('Hebrew language', M.decode('HNp').lang === 'Hebrew');
// other parts of speech
ok('proper name', say('HNp') === 'proper name', say('HNp'));
ok('personal pronoun', /^personal pronoun, third person/.test(say('HPp3ms')));
ok('adjective', /^adjective, masculine/.test(say('HAamsa')));
ok('cardinal number', /^number, /.test(say('HAcmpa')));
// bad input
ok('empty tag', M.decode('') === null);
ok('not a string', M.decode(null) === null);
ok('no language letter', M.decode('Vqp3ms') === null);
ok('unknown part of speech', M.decode('HZ') === null);
ok('an unknown letter is reported, not dropped quietly', M.decode('HVZp3ms').unknown.length === 1);
ok('a known tag reports nothing unknown', M.decode('HVqp3ms').unknown.length === 0);
// the build step: a sample in the same shape as the real files, with vowels, accents, a slash and a sof pasuq
const { parseBook, consonants } = await import('../../scripts/build/build-oshb.mjs');
const sample = `<verse osisID="Gen.1.1"><w lemma="b/7225" morph="HR/Ncfsa" id="01xyz">בְּ/רֵאשִׁ֖ית</w><w lemma="1254 a" morph="HVqp3ms" id="01abc">בָּרָ֣א</w><seg type="x-sof-pasuq">׃</seg></verse><verse osisID="Gen.1.2"><w lemma="1961" morph="HVqp3fs">הָיְתָ֥ה</w></verse>`;
const book = parseBook(sample);
ok(
  'verses are keyed chapter:verse',
  Object.keys(book).join() === '1:1,1:2',
  Object.keys(book).join()
);
ok(
  'a word keeps consonants, lemma and tag',
  book['1:1'][0] === 'בראשית|b/7225|HR/Ncfsa',
  book['1:1'][0]
);
ok('the sof pasuq is not a word', book['1:1'].length === 2);
ok('consonants drops vowels, accents and the slash', consonants('בְּ/רֵאשִׁ֖ית') === 'בראשית');
console.log(bad ? bad + ' of ' + n + ' checks FAILED' : 'All ' + n + ' checks passed');
process.exit(bad ? 1 : 0);
