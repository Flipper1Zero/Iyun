// A non-publishing pilot: prove that a daf can be separated from its
// tractate without changing text, annotations anchors or source metadata.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
const hash=s=>createHash('sha256').update(s).digest('hex');
const bytes=s=>Buffer.byteLength(s);
const compressed=s=>gzipSync(s,{level:9}).length;
export function splitDafs(document) {
  const {dapim,...metadata}=document;
  assert.ok(Array.isArray(dapim)&&dapim.length,'Nonempty tractate required');
  const seen=new Set(), records=[], payloads=new Map();
  for(const daf of dapim) {
    assert.ok(typeof daf.id==='string' && typeof daf.dafEn==='string' &&
      /^\d+[ab]$/.test(daf.dafEn) && !seen.has(daf.id),'Invalid or duplicate daf');
    seen.add(daf.id);
    const payload=JSON.stringify(daf), digest=hash(payload);
    records.push({id:daf.id,dafEn:daf.dafEn,dafHe:daf.dafHe,masechetEn:daf.masechetEn,
      masechetHe:daf.masechetHe,hasMargins:!!(daf.masoret?.length||daf.einMishpat?.length),
      bytes:bytes(payload),sha256:digest});
    payloads.set(daf.id,payload);
  }
  const index={schema:1,metadata,records};
  // Equality includes every unknown field, every word and all credits. Do not
  // reconstruct from a reduced set of fields.
  const restored={...index.metadata,dapim:index.records.map(record=>{
    const payload=payloads.get(record.id);
    assert.equal(hash(payload),record.sha256);
    return JSON.parse(payload);
  })};
  assert.deepEqual(restored,document);
  return {index,payloads};
}
function summary(label,document,oldCompressed,extraBytes=0) {
  const {index,payloads}=splitDafs(document);
  const indexJson=JSON.stringify(index), indexCompressed=compressed(indexJson);
  const sizes=[...payloads.values()].map(compressed).sort((a,b)=>a-b);
  const median=sizes[Math.floor(sizes.length/2)], largest=sizes.at(-1);
  const sample=label==='Shabbat'?'10b':'46a';
  const selected=index.records.find(r=>r.dafEn===sample);
  assert.ok(selected,'Representative daf missing');
  return {tractate:label,records:sizes.length,originalCompressed:oldCompressed,
    indexCompressed,medianDafCompressed:median,maxDafCompressed:largest,
    representativeDaf:sample,representativeCompressed:compressed(payloads.get(selected.id)),
    initialPilotCompressed:indexCompressed+compressed(payloads.get(selected.id))+extraBytes,
    totalShardCompressed:indexCompressed+sizes.reduce((a,b)=>a+b,0),
    objectCount:index.records.length+1,exactRoundTrip:true};
}
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
function run(dist) {
  const names=read(path.join(dist,'texts/names.json'));
  const rights=read(path.join(dist,'texts/rights-manifest.json'));
  assert.ok(rights.production,'Use the final rights-filtered production build');
  const results=[];
  const file=names.dafs.Shabbat;
  assert.ok(file,'Shabbat is unavailable');
  const raw=fs.readFileSync(path.join(dist,'texts/daf',file+'.json'),'utf8');
  results.push(summary('Shabbat',JSON.parse(raw),compressed(raw)));
  // Berakhot still has a separate canonical layout JS and loads its English
  // from the filtered book. This pilot reproduces the existing loader, rather
  // than treating the generated ordinary tractate layout as identical.
  const script=fs.readFileSync(path.join(dist,'daf-data.js'),'utf8'), window={};
  vm.runInNewContext(script,{window},{timeout:10000});
  const dapim=JSON.parse(JSON.stringify(window.IYUN_DAFS));
  const slug=names.books.Berakhot;
  let bookBytes=0;
  if(slug) {
    const raw=fs.readFileSync(path.join(dist,'texts/b',slug+'.json'),'utf8'), book=JSON.parse(raw);
    bookBytes=compressed(raw);
    if(Array.isArray(book.he)&&Array.isArray(book.en)) {
      const credit=book.enV && book.enV.title+' · '+(book.enV.license||'license not stated');
      for(const daf of dapim) {
        if(daf.translations?.length)continue;
        const match=/^(\d+)([ab])$/.exec(daf.dafEn);
        if(!match)continue;
        const i=(+match[1]-1)*2+(match[2]==='b'?1:0);
        if(!Array.isArray(book.en[i])||!Array.isArray(book.he[i]))continue;
        daf.translations=book.en[i].map((line,j)=>({
          label:'GEMARA',en:String(line||''),he:String(book.he[i][j]||''),credit
        })).filter(line=>line.en.trim());
      }
    }
  }
  const metadata={source:'Existing Berakhot layout JS and post-rights-filter English edition',
    bookSlug:slug||null};
  const normalized=JSON.parse(JSON.stringify({metadata,dapim}));
  results.push(summary('Berakhot',normalized,compressed(script)+bookBytes,
    compressed(fs.readFileSync(path.join(dist,'daf-palette.js'),'utf8'))));
  fs.mkdirSync('.smoke',{recursive:true});
  fs.writeFileSync('.smoke/daf-shard-report.json',JSON.stringify({scope:'offline payload pilot, not production timing or publication approval',results},null,2));
  console.log('Daf shard pilot: '+JSON.stringify(results));
}
if(process.argv.includes('--self-test')){
  const fixture={sources:{gemara:'fixture'},dapim:[{id:'a:2a',dafEn:'2a',gemara:'א',rashi:[{dh:'א',text:'ב'}],translations:[{he:'א',en:'one',credit:'fixture'}]},
    {id:'a:2b',dafEn:'2b',gemara:'ב',custom:{anchor:'m0'}}]};
  const data=splitDafs(fixture);
  assert.equal(data.payloads.size,2);
  assert.throws(()=>splitDafs({...fixture,dapim:[fixture.dapim[0],fixture.dapim[0]]}));
  console.log('Daf shard round-trip and duplicate-id fixtures passed');
} else run(process.argv[2]||'dist');
