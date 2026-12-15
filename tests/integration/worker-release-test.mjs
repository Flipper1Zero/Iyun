// workerd + persisted local R2; no remote writes or credentials
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
import {freePort} from '../../scripts/lib/free-port.mjs';
const cli=path.resolve('node_modules/.bin/wrangler'), dir=fs.mkdtempSync(path.join(os.tmpdir(),'iyun-release-'));
const env={...process.env,WRANGLER_SEND_METRICS:'false'}, headers={authorization:'Bearer local-fixture'};
const hash=b=>createHash('sha256').update(b).digest('hex'), wait=ms=>new Promise(r=>setTimeout(r,ms));
let child,base,log='',checks=0;
function ok(v,label){assert.ok(v,label);checks++;console.log('✓ '+label);}
async function start(){
  const port=await freePort(), inspector=await freePort();
  base='http://127.0.0.1:'+port;log='';
  child=spawn(cli,['dev','--local','--port',String(port),'--inspector-port',String(inspector),'--persist-to',dir,'--var','UPLOAD_KEY:local-fixture'],{env,stdio:['ignore','pipe','pipe']});
  for(const stream of [child.stdout,child.stderr])stream.on('data',b=>{log=(log+b).slice(-12000);});
  for(let i=0;i<120;i++){if(child.exitCode!==null)break;try{if((await fetch(base+'/api/status',{signal:AbortSignal.timeout(2000)})).ok)return;}catch{}await wait(500);}
  throw Error('Local Worker startup failed: '+log);
}
async function stop(){if(!child)return;const p=child;child=null;if(p.exitCode===null&&p.signalCode===null){const done=once(p,'exit');p.kill('SIGTERM');const timer=setTimeout(()=>p.kill('SIGKILL'),3000);try{await done;}finally{clearTimeout(timer);}}}
function fixture(label,old=false,many=false){
  const raw={'book.html':label,'gemara.html':label,'index.html':label+':index','sw.js':label,'texts/names.json':JSON.stringify({books:old?{'Old Book':'old-abc123'}:{},aliases:old?{old:'old-abc123'}:{},dafs:{}}),'texts/rights-manifest.json':JSON.stringify({production:true,policy:'open'})};
  raw['texts/daf-shards/shabbat/index.json']=JSON.stringify({label});
  if(old)raw['texts/b/old-abc123.json']='{"old":true}';
  if(many)for(let i=0;i<1002;i++)raw['fixture/'+String(i).padStart(4,'0')+'.txt']=label;
  const bytes=new Map(Object.keys(raw).sort().map(k=>[k,Buffer.from(raw[k])]));
  const body={schema:1,policy:'open',files:[...bytes].map(([path,b])=>({path,bytes:b.length,sha256:hash(b)}))};
  return {bytes,manifest:{...body,release:hash(JSON.stringify(body))}};
}
const id=f=>f.manifest.release;
const call=(op,params={},method='GET',body)=>fetch(base+'/__release?'+new URLSearchParams({op,...params}),{method,headers,body,signal:AbortSignal.timeout(30000)});
const activate=(f,previous)=>call('activate',{release:id(f)},'POST',JSON.stringify({expectedCurrent:previous}));
async function stage(f){assert.equal((await call('manifest',{},'POST',JSON.stringify(f.manifest))).status,200);const entries=[...f.bytes];let next=0;await Promise.all(Array.from({length:6},async()=>{while(next<entries.length){const [key,b]=entries[next++],gz=/\.(json|html)$/.test(key);const r=await call('file',{release:id(f),key,...(gz?{enc:'gzip'}:{})},'PUT',gz?gzipSync(b):b);assert.equal(r.status,200,await r.text());}}));}
try{
  await start();
  ok((await fetch(base+'/__upload?key=legacy-only.html',{method:'PUT',headers,body:'legacy'})).ok,'legacy seeded');
  ok(await (await fetch(base+'/legacy-only.html')).text()==='legacy','legacy served before migration');
  ok((await fetch(base+'/__release?op=active')).status===404,'release requires secret');
  const a=fixture('a',true,true),b=fixture('b'),c=fixture('c');
  await call('manifest',{},'POST',JSON.stringify(a.manifest));
  ok(!(await activate(a,null)).ok,'incomplete release refused');
  ok(!(await call('file',{release:id(a),key:'index.html',enc:'gzip'},'PUT',gzipSync('wrong'))).ok,'wrong gzip rejected');
  await stage(a);
  ok((await activate(a,null)).ok,'first activation with more than 1000 R2 objects');
  ok(await (await fetch(base+'/index.html')).text()==='a:index','gzip decoded correctly');
  ok((await fetch(base+'/legacy-only.html')).status===404,'legacy isolated');
  ok((await fetch(base+'/texts/b/old.json')).ok,'alias resolves');
  const direct=base+'/texts/b/old-abc123.json';
  const miss=await fetch(direct);
  ok(miss.headers.get('x-iyun-edge-cache')==='MISS' && await miss.text()==='{"old":true}','cache miss serves exact gzip bytes');
  let hit;
  for(let attempt=0;attempt<20;attempt++){
    const r=await fetch(direct+'?ignored='+attempt);
    const body=await r.text();
    assert.equal(body,'{"old":true}');
    if(r.headers.get('x-iyun-edge-cache')==='HIT'){hit=r;break;}
    await wait(100);
  }
  ok(hit?.headers.get('content-encoding')==='gzip','native cache hit preserves gzip');
  ok(hit.headers.get('cache-control')==='no-cache' && hit.headers.get('x-content-type-options')==='nosniff','cache hit preserves security and client revalidation');
  const conditional=await fetch(direct,{headers:{'if-none-match':hit.headers.get('etag')}});
  ok(conditional.status===304 && !conditional.headers.has('x-iyun-edge-cache'),'conditional request bypasses cache');
  const bypassed=await fetch(direct,{headers:{'cache-control':'no-cache'}});
  ok(bypassed.ok && !bypassed.headers.has('x-iyun-edge-cache') && await bypassed.text()==='{"old":true}','explicit revalidation bypasses cache');
  const head=await fetch(direct,{method:'HEAD'});
  ok(head.ok && !head.headers.has('x-iyun-edge-cache'),'HEAD bypasses cache');
  ok((await fetch(base+'/__edge/v1/'+id(a)+'/texts/b/old-abc123.json/body')).status===404,'synthetic cache key is not publicly reachable');
  const shardUrl=base+'/texts/daf-shards/shabbat/index.json';
  const shard=await fetch(shardUrl);
  ok(await shard.text()===JSON.stringify({label:'a'}),'old shard index read');
  ok((await fetch(base+'/__upload?key=index.html',{headers})).status===409,'legacy uploader disabled');
  ok((await (await call('file',{release:id(a),key:'index.html'})).json()).present===true,'stored metadata supports retry');
  await Promise.all([stage(b),stage(c)]);
  const race=await Promise.all([activate(b,id(a)),activate(c,id(a))]);
  ok(race.filter(r=>r.ok).length===1,'concurrent activations choose exactly one winner');
  const winner=race[0].ok?b:c;
  ok((await activate(winner,id(a))).ok,'winner retry idempotent');
  ok((await fetch(base+'/texts/b/old.json')).status===404,'removed alias stays removed');
  ok((await fetch(direct)).status===404,'cached revoked direct path stays removed');
  const changed=await fetch(shardUrl);
  ok(await changed.text()===JSON.stringify({label:winner===b?'b':'c'}),'same path after activation never serves old cache');
  ok(!(await activate(a,id(winner))).ok,'old rollback refused');
  await stop();
  const del=spawnSync(cli,['r2','object','delete','orbitdodge-mercava-site/__release/active.json','--local','--persist-to',dir],{env,encoding:'utf8',timeout:30000});
  assert.equal(del.status,0,del.stdout+del.stderr);
  await start();
  ok((await fetch(base+'/legacy-only.html')).status===500,'missing pointer fails closed across restart');
  ok((await fetch(base+'/__upload?key=index.html',{headers})).status===500,'missing pointer cannot reopen legacy upload');
  console.log('Local Worker/R2 release checks: '+checks+' passed');
}finally{await stop();fs.rmSync(dir,{recursive:true,force:true});}
