import fs from 'node:fs';
import path from 'node:path';
import { HEBREW_PINS } from '../build/library-edition-pins.mjs';
import { countSegments } from './build-library-inventory.mjs';
import { fileURLToPath } from 'node:url';
export function verifyPinnedBatch(root) {
  const textDir=path.join(root,'texts');
  const read=(file)=>JSON.parse(fs.readFileSync(path.join(textDir,file),'utf8'));
  const names=read('names.json'), rights=read('rights-manifest.json');
  if (rights.production!==true||rights.policy!=='allow-nc') throw new Error('Expected allow-nc production distribution');
  const result=[];
  for (const [title,pin] of Object.entries(HEBREW_PINS)) {
    const slug=names.books?.[title];
    if (typeof slug!=='string'||!(/^[a-z0-9-]+$/i.test(slug))) throw new Error('Pinned work not published: '+title);
    const decision=rights.books?.[slug];
    if (!['ship','strip-en'].includes(decision?.action)||decision.he?.edition!==pin.versionTitle||
      decision.he?.license!==pin.license) throw new Error('Pinned work failed rights gate: '+title);
    const rec=read('b/'+slug+'.json'), v=rec.heV;
    if (rec.title!==title||v?.title!==pin.versionTitle||v?.license!==pin.license||v?.source!==pin.versionSource||
        !/^[a-f0-9]{64}$/.test(v.sourceTextSha256??'')) throw new Error('Pinned work provenance missing: '+title);
    let count=countSegments(rec.he);
    for (const part of new Set(Object.values(rec.parts??{}))) {
      if (typeof part!=='string'||!(/^[a-z0-9-]+\.p\d+$/i.test(part))) throw new Error('Invalid pinned work part: '+title);
      count+=countSegments(read('b/'+part+'.json').he);
    }
    if (!count) throw new Error('Pinned work has no Hebrew: '+title);
    result.push({title,work_id:'iyun:'+slug,hebrew_segments:count,version:pin.versionTitle,license:pin.license,source_text_sha256:v.sourceTextSha256});
  }
  return result;
}
if (process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw new Error('Usage: node scripts/research/verify-pinned-library-batch.mjs DIST');
  console.log(JSON.stringify(verifyPinnedBatch(process.argv[2]),null,2));
}
