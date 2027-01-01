// Chapter-sized commentary pilot, derived only from post-rights-filter files.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
// These five Torah books share the chapter/verse alignment used by the printed layout.
const bases=['Genesis','Exodus','Leviticus','Numbers','Deuteronomy'];
const titles=bases.flatMap(title=>['Rashi on '+title,'Onkelos '+title]);
const chapters=node=>Array.isArray(node)?node:node&&Array.isArray(node[''])?node['']:null;
export function chapterData(rec,index) {
  return {he:chapters(rec.he)?.[index]??null,en:chapters(rec.en)?.[index]??null,
    ...(rec.heV?{heV:rec.heV}:{}),...(rec.enV?{enV:rec.enV}:{}),...(rec.drawings?{drawings:rec.drawings}:{})};
}
export function buildCommentaryChapters(dist) {
  const dir=path.join(dist,'texts'), names=JSON.parse(fs.readFileSync(path.join(dir,'names.json'),'utf8')),
    rights=JSON.parse(fs.readFileSync(path.join(dir,'rights-manifest.json'),'utf8'));
  const index={}; let count=0,bytes=0;
  fs.rmSync(path.join(dir,'chapters'),{recursive:true,force:true});
  for(const title of titles) {
    const slug=names.books?.[title], edition=rights.books?.[slug];
    if(typeof slug!=='string'||!/^[a-z0-9_-]+$/i.test(slug)||!edition||!['ship','strip-en'].includes(edition.action))continue;
    const rec=JSON.parse(fs.readFileSync(path.join(dir,'b',slug+'.json'),'utf8'));
    if(rec.parts)continue;
    const length=Math.max(chapters(rec.he)?.length||0,chapters(rec.en)?.length||0);
    if(!length||length>1000)continue;
    const files=[];
    for(let i=0;i<length;i++){
      const data=chapterData(rec,i);
      if(edition.action==='strip-en'&&(data.en!==null||data.enV))throw Error('Unfiltered English commentary');
      const json=JSON.stringify(data), hash=createHash('sha256').update(json).digest('hex');
      const file=slug+'.'+i+'.'+hash+'.json';
      fs.mkdirSync(path.join(dir,'chapters'),{recursive:true});
      fs.writeFileSync(path.join(dir,'chapters',file),json,{flag:'wx'});
      files.push(file);count++;bytes+=Buffer.byteLength(json);
    }
    index[title]=files;
  }
  return {index,count,bytes};
}
