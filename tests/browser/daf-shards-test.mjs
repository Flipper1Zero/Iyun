// Exercise opt-in reading against the actual rights-filtered distribution.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {freePort} from '../../scripts/lib/free-port.mjs';
// loaded with require, so scripts/maintenance/use-browser.cjs can swap the engine (it cannot reach a static import)
const {chromium}=createRequire(import.meta.url)('playwright');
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
    await page.goto(url);await readyDaf(page,first);
    const initial=await page.evaluate(()=>JSON.stringify(window.IYUN_READER.daf()));
    assert.ok(await page.evaluate(()=>!!window.IYUN_DAF_STORE&&!window.IYUN_DAF_STORE.allLoaded()));
    assert.equal(requests.filter(p=>/\/daf-shards\/.*\/[a-f0-9]{64}\.json$/.test(p)).length,1);
    assert.ok(!requests.some(p=>p==='/daf-data.js'||p.startsWith('/texts/daf/')||(title==='Berakhot'&&p==='/texts/b/'+names.books.Berakhot+'.json')),'no full layout or translation download');
    const baseline=await ctx.newPage();
    await baseline.goto(url+'&dafShards=0');await readyDaf(baseline,first);
    assert.ok(await baseline.evaluate(()=>!window.IYUN_DAF_STORE),'explicit legacy rollback works');
    assert.deepEqual(JSON.parse(initial),JSON.parse(await baseline.evaluate(()=>JSON.stringify(window.IYUN_READER.daf()))),'exact reader data parity');
    await baseline.close();
    assert.equal(await page.evaluate(d=>window.IYUN_READER.openDaf(d),second),true);
    await readyDaf(page,second);
    await page.goBack();await readyDaf(page,first);
    await page.goForward();await readyDaf(page,second);
    // Bookmark navigation must render the bookmarked page before updating state.
    await page.evaluate(()=>document.getElementById('bookmarkBtn').click());
    await page.evaluate(d=>window.IYUN_READER.openDaf(d),first);
    await page.evaluate(()=>document.querySelector('#bmList .bm-go').click());
    await readyDaf(page,second);
    // The actual tractate search UI loads the legacy data once, then returns real hits.
    const word=await page.evaluate(()=>Array.from(document.querySelectorAll('#colMain .w')).map(e=>e.textContent.replace(/[^א-ת]/g,'')).find(w=>w.length>=3));
    assert.ok(word,'search word present');
    await page.evaluate(()=>{document.getElementById('searchBtn').click();document.getElementById('scopeHere').click();});
    await page.fill('#searchInput',word);
    await page.waitForSelector('#searchList .sr-item');
    assert.ok(await page.evaluate(()=>window.IYUN_DAF_STORE.allLoaded()));
    await page.locator('#searchList .sr-item').first().click();
    await page.waitForFunction(()=>!!document.querySelector('.search-hit'));
    assert.deepEqual(errors,[]);
    await ctx.close();
    const fallback=await browser.newContext({serviceWorkers:'block'});
    await fallback.route('**/texts/daf-shards/**',route=>route.abort());
    const legacy=await fallback.newPage();
    await legacy.goto(url);await readyDaf(legacy,first);
    assert.ok(await legacy.evaluate(()=>!window.IYUN_DAF_STORE),'full reader remains available when index fails');
    await fallback.close();
    console.log(title+': first-daf parity, single payload, next/back/forward, full search data and fallback passed');
  }
  // Every distributed Bavli tractate must actually start via one hash-checked record.
  for(const [title,slug] of Object.entries(names.dafs)){
    if(title==='Shabbat'||title==='Berakhot')continue;
    const index=JSON.parse(fs.readFileSync('dist/texts/daf-shards/'+slug+'/index.json','utf8'));
    const record=index.records[0], ctx=await browser.newContext({serviceWorkers:'block'});
    try{
      const page=await ctx.newPage(),requests=[];
      page.on('request',r=>requests.push(new URL(r.url()).pathname));
      await page.goto(base+'/gemara.html?tractate='+encodeURIComponent(title)+'&daf='+record.dafEn);
      await page.waitForFunction(id=>window.IYUN_READER?.daf().id===id&&!!window.IYUN_DAF_STORE&&!!document.querySelector('#colMain .w'),record.id);
      assert.equal(requests.filter(p=>/\/daf-shards\/.*\/[a-f0-9]{64}\.json$/.test(p)).length,1);
      assert.ok(!requests.some(p=>p.startsWith('/texts/daf/')));
      console.log('Shard startup: '+title+' '+record.dafEn);
    }finally{await ctx.close();}
  }
  // Install a real offline pack with the service worker, then navigate without a connection.
  const offline=await browser.newContext();
  try{
    const page=await offline.newPage();
    const url=base+'/gemara.html?tractate=Shabbat&daf=10b';
    await page.goto(url);
    await page.evaluate(()=>navigator.serviceWorker.ready);
    await page.reload();
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller&&!!window.IYUN_READER&&!!window.IYUN_PACKS?.download);
    await page.evaluate(()=>window.IYUN_PACKS.download('Shabbat'));
    assert.ok((await page.evaluate(()=>window.IYUN_PACKS.verify('Shabbat'))).ok,'saved pack verifies');
    // WebKit's offline emulation fails every navigation, even one the service worker would answer, so there the server is really stopped instead (as in offline-cold-open-test.mjs)
    if(browser.browserType().name()==='webkit'){const gone=new Promise(r=>server.once('exit',r));server.kill('SIGKILL');await gone;}
    else await offline.setOffline(true);
    await page.reload();
    await page.waitForFunction(()=>window.IYUN_READER?.daf().dafEn==='10b'&&!!document.querySelector('#colMain .w'));
    assert.equal(await page.evaluate(()=>window.IYUN_READER.openDaf('11a')),true);
    await page.waitForFunction(()=>window.IYUN_READER?.daf().dafEn==='11a');
    await page.waitForFunction(()=>typeof window.IYUN_OPEN_TOOL==='function');
    await page.evaluate(()=>window.IYUN_OPEN_TOOL('flowcharts'));
    await page.waitForSelector('.personal-flow');
    console.log('Real saved Shabbat pack: verified, offline navigation and lazy flowchart passed');
  }finally{await offline.close();}
} finally {if(browser)await browser.close();server.kill();fs.rmSync(data,{recursive:true,force:true});}
