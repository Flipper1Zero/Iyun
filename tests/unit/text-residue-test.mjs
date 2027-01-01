// escaped html that turns into a real tag after decoding is stripped, angle brackets that are part of the text are kept (IY-T032), run: node tests/unit/text-residue-test.mjs
import assert from 'node:assert/strict';
import { stripHtmlResidue as f, stripFootnotes as nf, stripStuckNoteNumbers as nn, notesInLine as own, OWN_NOTES } from '../../scripts/lib/text-residue.mjs';
assert.equal(f('<p>"Kill": Why did he repeat').trim(), '"Kill": Why did he repeat');
assert.equal(f('as it says,<br>Who is the humblest').replace(/\s+/g, ' '), 'as it says, Who is the humblest');
assert.equal(f('and I trod them.<sup>9 The form of the verb seems to indicate the future'), 'and I trod them.');
assert.equal(f('word<sup>12</sup> next'), 'word next');
assert.equal(f('word<sup class="footnote-marker">3</sup> next'), 'word next');
// emendation brackets stay
for (const s of ['Rebbi <aḥa>10 (Note 116) and', 'When a person learns <Torah>, it', '<I also heard from the Rav:> When', 'plain text', '', 'a < b and c > d']) assert.equal(f(s), s);
assert.equal(f(undefined), undefined);
// a footnote with an italic term inside is dropped whole, with its marker (Yerushalmi, IY-T029)
const raw = 'a black day<sup class="footnote-marker">86</sup><i class="footnote">Greek translation of Latin <i>dies ater</i>, a black day. <i>Dies postridiani</i>, were inauspicious.</i>. Rebbi Yudan from Antodra<sup class="footnote-marker">87</sup><i class="footnote">Or Antondra; cf. <a class="refLink" href="/x"><i>Berakhot</i>4:1 Note 72</a>.</i> said, if one sows lentils';
assert.equal(nf(raw), 'a black day. Rebbi Yudan from Antodra said, if one sows lentils');
assert.equal(nf('plain <i>italic</i> text'), 'plain <i>italic</i> text');
assert.equal(nf('x<i class="footnote">simple</i>y'), 'xy');
assert.equal(nf('x<i class="footnote">never closed <i>a</i>'), 'x');
assert.equal(nf(undefined), undefined);
// a note the author wrote himself stays, whole, and its star goes
assert.equal(own('x <sup class="footnote-marker"> *</sup><i class="footnote">his <i>own</i> gloss</i>y'), 'x  [his <i>own</i> gloss] y');
assert.ok(OWN_NOTES.test('Ohr Sameach on Mishneh Torah, Divorce') && !OWN_NOTES.test('Kessef Mishneh on Mishneh Torah, Vows'));
// note numbers typed into the Yerushalmi translation with no tag (V4-066)
for (const [a, b] of [['29 of Adar, the first of Sivan4, and the 29', '29 of Adar, the first of Sivan, and the 29'], ['a second time.105”', 'a second time.”'], ['the House of Shammai.13', 'the House of Shammai.'], ['[all tithe of]78 your produce', '[all tithe of] your produce'], ['in any case160? Rebbi', 'in any case? Rebbi']]) assert.equal(nn(a), b);
// real numbers stay
for (const s of ['(Num.19:19)', '(Is.6)', 'only up to25 years', 'every24hours', 'before the Eterna1. ', 'following the Mishnah12: “Eight', 'Israel, 30’000. He', '(Zabim I,6)', 'Qiddušin4:1', 'the 29 of Adar', 'verse 3a']) assert.equal(nn(s), s);
assert.equal(nn(undefined), undefined);
console.log('text residue test ok');
