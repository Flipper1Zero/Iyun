// escaped html that turns into a real tag after decoding is stripped, angle brackets that are part of the text are kept (IY-T032), run: node tests/unit/text-residue-test.mjs
import assert from 'node:assert/strict';
import { stripHtmlResidue as f } from '../../scripts/lib/text-residue.mjs';
assert.equal(f('<p>"Kill": Why did he repeat').trim(), '"Kill": Why did he repeat');
assert.equal(f('as it says,<br>Who is the humblest').replace(/\s+/g, ' '), 'as it says, Who is the humblest');
assert.equal(f('and I trod them.<sup>9 The form of the verb seems to indicate the future'), 'and I trod them.');
assert.equal(f('word<sup>12</sup> next'), 'word next');
assert.equal(f('word<sup class="footnote-marker">3</sup> next'), 'word next');
// emendation brackets stay
for (const s of ['Rebbi <aḥa>10 (Note 116) and', 'When a person learns <Torah>, it', '<I also heard from the Rav:> When', 'plain text', '', 'a < b and c > d']) assert.equal(f(s), s);
assert.equal(f(undefined), undefined);
console.log('text residue test ok');
