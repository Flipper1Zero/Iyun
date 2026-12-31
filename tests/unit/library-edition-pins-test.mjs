import assert from 'node:assert/strict';
import { HEBREW_PINS, choosePinnedHebrew, validatePinnedHebrew } from '../../scripts/build/library-edition-pins.mjs';
assert.equal(Object.keys(HEBREW_PINS).length,7);
assert.equal(choosePinnedHebrew('Genesis',[]),null);
for (const [title,pin] of Object.entries(HEBREW_PINS)) {
  const entry={versionTitle:pin.versionTitle,json_url:pin.url};
  assert.equal(choosePinnedHebrew(title,[{versionTitle:'merged'},entry]),entry);
  assert.throws(()=>choosePinnedHebrew(title,[]));
  assert.throws(()=>choosePinnedHebrew(title,[entry,entry]));
  assert.throws(()=>choosePinnedHebrew(title,[{...entry,json_url:'other'}]));
  const source={title,versionTitle:pin.versionTitle,language:'he',actualLanguage:'he',
       license:pin.license,versionSource:pin.versionSource,text:[['טקסט לבדיקה']]};
  assert.match(validatePinnedHebrew(title,source).sourceTextSha256,/^[a-f0-9]{64}$/);
  for(const [key,value] of [['title','other'],['versionTitle','merged'],['language','en'],['actualLanguage','en'],['license','unknown'],['versionSource','other'],['text',null]]) {
    assert.throws(()=>validatePinnedHebrew(title,{...source,[key]:value}));
  }
}
console.log('Pinned expansion edition tests passed');

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { verifyPinnedBatch } from '../../scripts/research/verify-pinned-library-batch.mjs';
const root=fs.mkdtempSync(path.join(os.tmpdir(),'iyun-pins-'));
try {
  const dir=path.join(root,'texts');
  fs.mkdirSync(path.join(dir,'b'),{recursive:true});
  const books={}, decisions={};
  for (const [i,[title,pin]] of Object.entries(HEBREW_PINS).entries()) {
    const slug='fixture-'+i;
    books[title]=slug;
    decisions[slug]={action:'ship',he:{edition:pin.versionTitle,license:pin.license}};
    fs.writeFileSync(path.join(dir,'b',slug+'.json'),JSON.stringify({title,he:['test'],heV:{title:pin.versionTitle,license:pin.license,source:pin.versionSource,sourceTextSha256:'a'.repeat(64)}}));
  }
  fs.writeFileSync(path.join(dir,'names.json'),JSON.stringify({books}));
  fs.writeFileSync(path.join(dir,'rights-manifest.json'),JSON.stringify({production:true,policy:'allow-nc',books:decisions}));
  assert.equal(verifyPinnedBatch(root).length,7);
  decisions['fixture-0'].action='withhold';
  fs.writeFileSync(path.join(dir,'rights-manifest.json'),JSON.stringify({production:true,policy:'allow-nc',books:decisions}));
  assert.throws(()=>verifyPinnedBatch(root));
} finally { fs.rmSync(root,{recursive:true,force:true}); }
