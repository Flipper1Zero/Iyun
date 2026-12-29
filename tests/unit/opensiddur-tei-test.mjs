import assert from 'node:assert/strict';
import {
  classifyTeiLicense,
  classifyTeiReadiness,
  normalizeTeiTitle,
  parseTeiProject,
  projectKind,
  stripXmlText,
} from '../../scripts/lib/opensiddur-tei.mjs';

const sample = `<tei:TEI xmlns:tei="http://www.tei-c.org/ns/1.0" xmlns:j="urn:test" xml:lang="he">
  <tei:teiHeader><tei:fileDesc><tei:titleStmt>
    <tei:title type="main" xml:lang="he">סִדּוּר אַשְׁכְּנַז</tei:title>
    <tei:title type="alt" xml:lang="en">Ashkenazi Siddur</tei:title>
    <tei:author>Philip Birnbaum</tei:author>
  </tei:titleStmt><tei:publicationStmt>
    <tei:idno type="urn">urn:x-opensiddur:text:siddur:siddur@sample-he</tei:idno>
    <tei:availability><tei:licence target="https://creativecommons.org/licenses/by-sa/4.0/">Creative Commons Attribution-ShareAlike 4.0</tei:licence></tei:availability>
  </tei:publicationStmt><tei:sourceDesc><tei:bibl><tei:date when="1949">1949</tei:date></tei:bibl></tei:sourceDesc>
  </tei:fileDesc></tei:teiHeader><tei:text><tei:body><j:transclude target="urn:test"/></tei:body></tei:text>
</tei:TEI>`;
const p = parseTeiProject(sample, 'siddur-sample-he');
assert.equal(p.title, 'סִדּוּר אַשְׁכְּנַז');
assert.equal(p.alternate_titles, 'Ashkenazi Siddur');
assert.equal(p.language, 'he');
assert.equal(p.author, 'Philip Birnbaum');
assert.equal(p.publication_year, 1949);
assert.equal(p.canonical_work_id, 'urn:x-opensiddur:text:siddur:siddur');
assert.equal(p.license_class, 'cc-by-sa');
assert.equal(p.project_kind, 'siddur');
assert.equal(p.transclusion_count, 1);
assert.equal(classifyTeiLicense('CC0 Public Domain'), 'public-domain-or-cc0');
assert.equal(classifyTeiLicense('CC BY 4.0'), 'cc-by');
assert.equal(classifyTeiLicense('CC BY-NC-SA 4.0'), 'non-commercial');
assert.equal(classifyTeiLicense('All Rights Reserved'), 'restricted');
assert.equal(classifyTeiLicense(''), 'unknown');
assert.equal(projectKind('machzor-expanded', 'Expanded Machzor'), 'machzor');
assert.equal(projectKind('chumash-opensiddur-he', 'חֻמָּשׁ'), 'tanakh-or-chumash');
assert.equal(projectKind('selichoth-asher-1912-opensiddur-he', 'Asher Selichoth'), 'selichot');
assert.equal(projectKind('siddur-expanded-opensiddur-he', 'סידור אשכנז מורחב'), 'siddur');
assert.equal(projectKind('piyyut-opensiddur-he', 'Piyyut'), 'piyyut');
assert.equal(normalizeTeiTitle('סִדּוּר אַשְׁכְּנַז'), normalizeTeiTitle('סדור אשכנז'));
assert.equal(stripXmlText('<tei:p>one <tei:hi>two</tei:hi> &amp; three</tei:p>'), 'one two & three');
assert.equal(classifyTeiReadiness({ license_class: 'unknown' }), 'rights-review-hold');
assert.equal(classifyTeiReadiness({ license_class: 'cc-by-sa', content_files: 0, text_chars: 0, text_elements: 0, transclusion_count: 1 }), 'composite-or-structure-review');
assert.equal(classifyTeiReadiness({ license_class: 'cc-by-sa', content_files: 3, text_chars: 1000, text_elements: 10, publication_year: 1949, transclusion_count: 0 }), 'text-present-source-rights-review');
assert.equal(classifyTeiReadiness({ license_class: 'public-domain-or-cc0', content_files: 3, text_chars: 1000, text_elements: 10, publication_year: 1890, transclusion_count: 0 }), 'human-text-review');

console.log('Open Siddur TEI metadata and rights checks: 21 passed');
