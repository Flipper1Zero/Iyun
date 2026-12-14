// The homepage uses only a few lines of each featured passage. Generate these
// after the rights gate, without touching the original text library.
import fs from 'node:fs';
import path from 'node:path';
const requests = [
  ['Berakhot','2a',3,0],
  ['Rashi on Berakhot','2a',8,0],
  ['Tosafot on Berakhot','2a',5,0],
  ['Genesis','1',3,3],
  ['Rashi on Genesis','1',1,0],
  ['Mishneh Torah, Foundations of the Torah','1',3,0],
];
function read(file) { return JSON.parse(fs.readFileSync(file,'utf8')); }
function flatten(value, out=[]) {
  if(typeof value==='string' && value) out.push(value);
  else if(Array.isArray(value)) for(const child of value) flatten(child,out);
  return out;
}
function lines(rec,item,lang) {
  // Featured passages use simple chapter/amud outlines; do not guess at split editions.
  if(item.pk || rec.parts) return [];
  const root=rec[lang];
  return flatten(item.all ? root : item.i!=null ? root?.[item.i] : root);
}
export function homePreviews(dist) {
  const dir=path.join(dist,'texts');
  const names=read(path.join(dir,'names.json'));
  const rights=read(path.join(dir,'rights-manifest.json'));
  const sections={};
  for(const [title,id,heCount,enCount] of requests) {
    const slug=names.books?.[title], edition=rights.books?.[slug];
    if(typeof slug!=='string' || !/^[a-z0-9_-]+$/i.test(slug) || !edition || !['ship','strip-en'].includes(edition.action)) continue;
    const rec=read(path.join(dir,'b',slug+'.json'));
    const item=rec.outline?.find(o=>String(o.id)===id);
    if(!item) continue;
    const he=edition.he ? lines(rec,item,'he').slice(0,heCount) : [];
    const en=edition.en && edition.action==='ship' ? lines(rec,item,'en').slice(0,enCount) : [];
    if(!he.length) continue;
    sections[title+'|'+id]={he,en,source:{title,ref:id,slug,he:edition.he,...(en.length?{en:edition.en}:{})}};
  }
  return {schema:1,sections};
}
export function embedHomePreviews(html,data) {
  // Source-only placeholders are not a substitute for rights-filtered text.
  let result=html;
  const replacements=[
    [/(<div class="daf-tos" data-part="tos1"><p>)[\s\S]*?(<\/p>)/,'$1$2'],
    [/(<div class="daf-gem"><p>)[\s\S]*?(<\/p>)/,'$1$2'],
    [/(<div class="daf-ras" data-part="ras1"><p>)[\s\S]*?(<\/p>)/,'$1$2'],
    [/(<div class="chumash-he" lang="he" dir="rtl">)[\s\S]*?(<\/div>)/,'$1$2'],
    [/(<ol class="rambam-list">)[\s\S]*?(<\/ol>)/,'$1$2'],
  ];
  for(const [pattern,replacement] of replacements) {
    if(!pattern.test(result)) throw Error('Homepage preview markup changed: '+pattern);
    result=result.replace(pattern,replacement);
  }
  const json=JSON.stringify(data).replace(/</g,'\\u003c');
  if(Buffer.byteLength(json)>65536) throw Error('Homepage preview exceeds 64 KiB');
  const marker='<script src="home.js"></script>';
  if(!result.includes(marker)) throw Error('Homepage preview script missing');
  return result.replace(marker,()=>'<script type="application/json" id="builtHomePreviews">'+json+'</script>\n    '+marker);
}
