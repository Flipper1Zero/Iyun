// Exercise opt-in reading against the actual rights-filtered distribution.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import {freePort} from '../../scripts/lib/free-port.mjs';
const port=await freePort(), base='http://127.0.0.1:'+port;
const data=fs.mkdtempSync(path.join(os.tmpdir(),'iyun-shards-'));
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1',IYUN_SERVE_DIST:'1',IYUN_DATA_DIR:data},stdio:'ignore'});
let browser;
try {
  let ready=false;
  for(let i=0;i<100;i++){try{if((await fetch(base+'/api/status')).ok){ready=true;break;}}catch{} await new Promise(r=>setTimeout(r,150));}
  assert.ok(ready,'server started');
  browser=await chromium.launch();
  const names=JSON.parse(fs.readFileSync('dist/texts/names.json','utf8'));
  for(const [title,first,second] of [['Shabbat','10b','11a'],['Berakhot','46a','46b']]){
    const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
    const page=await ctx.newPage(), requests=[], errors=[];
    page.on('request',r=>requests.push(new URL(r.url()).pathname));
    page.on('pageerror',e=>errors.push(e.message));
    const url=base+'/gemara.html?tractate='+title+'&daf='+first;
    const readyDaf=async(p,d)=>p.waitForFunction(d=>window.IYUN_READER?.daf().dafEn===d&&document.querySelector('#colMain .w'),d);
    await page.goto(url+'&dafShards=1');await readyDaf(page,first);
    const initial=await page.evaluate(()=>JSON.stringify(window.IYUN_READER.daf()));
    assert.ok(await page.evaluate(()=>!!window.IYUN_DAF_STORE&&!window.IYUN_DAF_STORE.allLoaded()));
    assert.equal(requests.filter(p=>/\/daf-shards\/.*\/[a-f0-9]{64}\.json$/.test(p)).length,1);
    assert.ok(!requests.some(p=>p==='/daf-data.js'||p.startsWith('/texts/daf/')||(title==='Berakhot'&&p==='/texts/b/'+names.books.Berakhot+'.json')),'no full layout or translation download');
    const baseline=await ctx.newPage();
    await baseline.goto(url);await readyDaf(baseline,first);
    assert.deepEqual(JSON.parse(initial),JSON.parse(await baseline.evaluate(()=>JSON.stringify(window.IYUN_READER.daf()))),'exact reader data parity');
    await baseline.close();
    assert.equal(await page.evaluate(d=>window.IYUN_READER.openDaf(d),second),true);
    await readyDaf(page,second);
    await page.goBack();await readyDaf(page,first);
    await page.goForward();await readyDaf(page,second);
    await page.evaluate(()=>window.IYUN_DAF_STORE.all());
    assert.ok(await page.evaluate(()=>window.IYUN_DAF_STORE.allLoaded()));
    assert.deepEqual(errors,[]);
    await ctx.close();
    const fallback=await browser.newContext({serviceWorkers:'block'});
    await fallback.route('**/texts/daf-shards/**',route=>route.abort());
    const legacy=await fallback.newPage();
    await legacy.goto(url+'&dafShards=1');await readyDaf(legacy,first);
    assert.ok(await legacy.evaluate(()=>!window.IYUN_DAF_STORE),'full reader remains available when index fails');
    await fallback.close();
    console.log(title+': first-daf parity, single payload, next/back/forward, full search data and fallback passed');
  }
} finally {if(browser)await browser.close();server.kill();fs.rmSync(data,{recursive:true,force:true});}
