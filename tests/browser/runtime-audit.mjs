// report-only browser coverage and performance audit of the actual public build
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import {createRequire} from 'node:module';
import { freePort } from '../../scripts/lib/free-port.mjs';
// loaded with require, so scripts/maintenance/use-browser.cjs can swap the engine (it cannot reach a static import)
const {chromium}=createRequire(import.meta.url)('playwright');

const port = await freePort();
const origin = 'http://127.0.0.1:' + port;
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'iyun-audit-'));
const server = spawn(process.execPath, ['server.js'], {
  env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', IYUN_DATA_DIR: data, IYUN_SERVE_DIST: '1' },
  stdio: ['ignore', 'pipe', 'pipe']
});
let startupLog = '', serverError;
for (const stream of [server.stdout, server.stderr]) stream.on('data', chunk => { startupLog = (startupLog + chunk).slice(-8000); });
server.on('error', error => { serverError = error; });
let browser;
const reports = [], coverage = new Map();
const pages = fs.readdirSync('dist').filter(f => f.endsWith('.html')).sort().map(f =>
  f === 'gemara.html' ? f + '?tractate=Berakhot&daf=46a' :
  f === 'book.html' ? f + '?name=Bereishit&category=Tanach&group=Torah&ref=1' : f);
pages.push('gemara.html?tractate=Shabbat&daf=10b', 'book.html?name=Brachot&category=Talmud%20Yerushalmi&group=Zeraim&ref=1');
// Explicitly compare the rollback route with normal links in the full-shard build.
for (let i=0;i<pages.length;i++) {
  if (pages[i].startsWith('gemara.html?')) pages[i]+='&dafShards=0';
}
pages.push('gemara.html?tractate=Berakhot&daf=46a','gemara.html?tractate=Shabbat&daf=10b');
const keyPages = new Set(['index.html','gemara.html','book.html','chazarah.html','limud-yomi.html']);
const delay = ms => new Promise(r=>setTimeout(r,ms));
// only Chromium can report which bytes of a script or style ran; other engines still do every load, check and interaction
const canCover = chromium.name() === 'chromium';
function collect(entries, kind) {
  for (const e of entries) {
    if (!e.url.startsWith(origin + '/')) continue;
    const url = new URL(e.url), name = url.pathname;
    const source = kind === 'js' ? e.source : e.text;
    if (!/\.(js|css)$/.test(name) || typeof source !== 'string' || !source.length) continue;
    const key = kind + ':' + name;
    const row = coverage.get(key) || {kind, path:name, sourceLength:source.length, ranges:[], samples:0};
    if (row.sourceLength !== source.length) throw Error('Source changed during audit: ' + name);
    const ranges = kind === 'js' ? executedRanges(e.functions) : e.ranges.map(r=>[r.start,r.end]);
    row.ranges.push(...ranges);
    row.samples++;
    coverage.set(key,row);
  }
}
// V8 ranges are nested; an unexecuted inner block overrides its executed parent.
function executedRanges(functions) {
  const events = [];
  for (const fn of functions) for (const r of fn.ranges) {
    const entry = { a:r.startOffset, b:r.endOffset, count:r.count };
    if (entry.b > entry.a) events.push({at:entry.a,entry,start:true},{at:entry.b,entry,start:false});
  }
  events.sort((a,b)=>a.at-b.at || Number(a.start)-Number(b.start));
  const active = new Set(), result=[];
  let last = 0;
  for (const event of events) {
    if(event.at>last && active.size) {
      const inner=[...active].sort((a,b)=>(a.b-a.a)-(b.b-b.a)||a.count-b.count)[0];
      if(inner.count>0) result.push([last,event.at]);
    }
    if(event.start) active.add(event.entry); else active.delete(event.entry);
    last=event.at;
  }
  return result;
}
function union(ranges) {
  let end = 0, covered = 0;
  for (const [a,b] of ranges.sort((x,y)=>x[0]-y[0])) {
    covered += Math.max(0,b-Math.max(a,end));
    end = Math.max(end,b);
  }
  return covered;
}
try {
  let ready = false;
  for(let i=0;i<100;i++){
    if (server.exitCode !== null || serverError) break;
    try { if((await fetch(origin+'/api/status')).ok){ready=true;break;} } catch {}
    await delay(200);
  }
  if(!ready) throw Error('Audit server did not start: ' + (serverError?.message || startupLog || 'no startup output'));
  browser = await chromium.launch();
  for (const viewport of [{width:1440,height:900},{width:390,height:844}]) {
    for (const route of pages) {
      const name = route.split('?')[0];
      const runs = keyPages.has(name) ? 3 : 1;
      for(let run=0;run<runs;run++){
        const ctx = await browser.newContext({viewport, serviceWorkers:'block', reducedMotion:'reduce'});
        try {
          const page = await ctx.newPage();
          const errors=[];
          page.on('pageerror',e=>errors.push(e.message));
          // prevent external calls; audit local assets only
          await ctx.route('**/*',route=>route.request().url().startsWith(origin+'/') ? route.continue() : route.abort());
          await page.addInitScript(()=>{
            window.auditMetrics={lcp:null,cls:0,layoutShiftTotal:0,shifts:[],longTasks:0,longTaskMs:0};
            let first=-1,last=-1,session=0;
            for(const type of ['largest-contentful-paint','layout-shift','longtask']){
              try { new PerformanceObserver(list=>{
                for(const e of list.getEntries()){
                  if(type==='largest-contentful-paint') window.auditMetrics.lcp=e.startTime;
                  if(type==='layout-shift'&&!e.hadRecentInput) {
                    const m=window.auditMetrics;
                    m.layoutShiftTotal+=e.value;
                    if(first<0||e.startTime-last>1000||e.startTime-first>5000){first=e.startTime;session=0;}
                    session+=e.value;last=e.startTime;m.cls=Math.max(m.cls,session);
                    m.shifts.push({at:e.startTime,value:e.value,sources:(e.sources||[]).map(s=>{
                      const n=s.node;return {tag:n?.nodeName,id:n?.id||'',className:typeof n?.className==='string'?n.className.slice(0,120):'',from:[s.previousRect.x,s.previousRect.y,s.previousRect.width,s.previousRect.height],to:[s.currentRect.x,s.currentRect.y,s.currentRect.width,s.currentRect.height]};
                    })});
                  }
                  if(type==='longtask'){window.auditMetrics.longTasks++;window.auditMetrics.longTaskMs+=e.duration;}
                }
              }).observe({type,buffered:true}); } catch {}
            }
          });
          // timings are taken before enabling instrumented coverage; coverage is a separate pass
          const response=await page.goto(origin+'/'+route,{waitUntil:'load',timeout:30000});
          if(!response?.ok()) throw Error('Non-successful route '+route);
          let contentReady=null;
          if(name==='gemara.html') { await page.waitForSelector('#colMain .w', {state:'attached'}); contentReady=await page.evaluate(()=>performance.now()); if(!route.includes('dafShards=0') && !await page.evaluate(()=>!!window.IYUN_DAF_STORE&&!window.IYUN_DAF_STORE.allLoaded())) throw Error('Per-daf audit unexpectedly fell back'); }
          if(name==='book.html') { await page.waitForFunction(()=>document.querySelector('#bookText .word') || document.querySelector('#bookText .retry')); contentReady=await page.evaluate(()=>performance.now()); }
          if(name==='index.html'){
            await page.waitForFunction(()=>document.querySelector('.daf-gem p')?.textContent.length>120);
            const preview=await page.evaluate(()=>({
              generated:!!document.getElementById('builtHomePreviews'),
              bookRequests:performance.getEntriesByType('resource').filter(r=>new URL(r.name).pathname.startsWith('/texts/b/')).length
            }));
            if(!preview.generated || preview.bookRequests) throw Error('Homepage preview fetched whole books: '+JSON.stringify(preview));
          }
          await page.waitForTimeout(1000);
          const metrics=await page.evaluate(()=>{
            const n=performance.getEntriesByType('navigation')[0], resources=performance.getEntriesByType('resource');
            return {...window.auditMetrics, domContentLoaded:n.domContentLoadedEventEnd, load:n.loadEventEnd, ttfb:n.responseStart,
              fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime??null,
              requests:resources.length, transferBytes:resources.reduce((s,r)=>s+r.transferSize, n.transferSize),
              decodedBytes:resources.reduce((s,r)=>s+r.decodedBodySize,n.decodedBodySize),
              largestResources:resources.filter(r=>r.name.startsWith(location.origin+'/')).sort((a,b)=>b.transferSize-a.transferSize).slice(0,10).map(r=>({path:new URL(r.name).pathname,transferBytes:r.transferSize,decodedBytes:r.decodedBodySize,duration:r.duration}))};
          });
          if(name==='gemara.html'){
            const eager=await page.evaluate(()=>performance.getEntriesByType('resource').filter(r=>/\/(personal-flow|audio-sync|media-manager|chipus-log)\.js$/.test(new URL(r.name).pathname)).map(r=>r.name));
            if(eager.length) throw Error('Optional tools loaded eagerly: '+eager.join(','));
          }
          if(name==='book.html' && await page.locator('#bookText .retry').count()) throw Error('Book did not load: '+route);
          if (!Number.isFinite(metrics.domContentLoaded) || !Number.isFinite(metrics.load) ||
              metrics.requests < 1 || metrics.decodedBytes < 1 ||
              (['gemara.html','book.html'].includes(name) && !Number.isFinite(contentReady)))
            throw Error('Incomplete timing measurements for ' + route);
          reports.push({route,width:viewport.width,run,contentReady,metrics,errors});
          console.log(JSON.stringify({route,width:viewport.width,run,contentReady,metrics,errors}));
          if(run===0){
            if(canCover) await page.coverage.startJSCoverage({resetOnNavigation:false});
            if(canCover) await page.coverage.startCSSCoverage({resetOnNavigation:false});
            await page.reload({waitUntil:'load'});
            if(name==='gemara.html') await page.waitForSelector('#colMain .w', {state:'attached'});
            if(name==='book.html') await page.waitForFunction(()=>document.querySelector('#bookText .word') || document.querySelector('#bookText .retry'));
            // sample actual interactions without signing in or writing study data
            if(name==='index.html'){
              // Switching the built cards needs neither a connection nor a cached book.
              await page.waitForFunction(()=>document.querySelector('.daf-gem p')?.textContent.length>120);
              await ctx.setOffline(true);
              try {
                await page.evaluate(()=>document.querySelector('.stack-card[data-depth="0"] .stack-hit').click());
                await page.waitForFunction(()=>document.querySelectorAll('.chumash-he .vnum').length>=3);
                await page.evaluate(()=>document.querySelector('.stack-card[data-depth="0"] .stack-hit').click());
                await page.waitForFunction(()=>document.querySelectorAll('.rambam-list li').length>=3);
              } finally { await ctx.setOffline(false); }
              if(await page.evaluate(()=>performance.getEntriesByType('resource').some(r=>new URL(r.name).pathname.startsWith('/texts/b/'))))
                throw Error('Selected preview downloaded whole books');
              await page.evaluate(()=>window.IYUN_OPEN_SEARCH?.('Berakhot'));
              await page.waitForTimeout(300);
              await page.evaluate(()=>document.getElementById('searchClose')?.click());
              await page.evaluate(()=>window.IYUN_OPEN_LIBRARY?.('Talmud'));
            }
            if(name==='gemara.html'){
              await page.evaluate(()=>window.IYUN_READER?.goSegment(1));
              await page.waitForFunction(()=>typeof window.IYUN_OPEN_TOOL==='function');
              await page.evaluate(()=>window.IYUN_OPEN_TOOL('flowcharts'));
              await page.waitForSelector('.personal-flow');
              await page.evaluate(()=>document.getElementById('toolClose').click());
            }
            await page.waitForTimeout(500);
            if(canCover) collect(await page.coverage.stopJSCoverage(),'js');
            if(canCover) collect(await page.coverage.stopCSSCoverage(),'css');
          }
        } finally { await ctx.close(); }
      }
    }
  }
  const expected = 2 * pages.reduce((count, route) => count + (keyPages.has(route.split('?')[0]) ? 3 : 1), 0);
  if (reports.length !== expected || (canCover && (!coverage.size ||
      ![...coverage.values()].some(r=>r.kind==='js') || ![...coverage.values()].some(r=>r.kind==='css'))))
    throw Error('Incomplete runtime audit: ' + reports.length + '/' + expected + ' timing samples; ' + coverage.size + ' assets');
} finally {
  if(browser) await browser.close();
  server.kill();
  fs.rmSync(data,{recursive:true,force:true});
  const assets=[...coverage.values()].map(({ranges,...r})=>({...r,coveredLength:union(ranges)})).sort((a,b)=>(b.sourceLength-b.coveredLength)-(a.sourceLength-a.coveredLength));
  fs.mkdirSync('.smoke',{recursive:true});
  fs.writeFileSync('.smoke/runtime-audit.json',JSON.stringify({commit:process.env.GITHUB_SHA||null,scope:'local public build; cold contexts; sampled interactions; source lengths in UTF-16 units, not network bytes',reports,assets},null,2));
  console.log('Audit artifact: .smoke/runtime-audit.json; '+reports.length+' timing samples; '+assets.length+' covered assets');
  console.log('Largest observed unused source ranges (not deletion candidates):',JSON.stringify(assets.slice(0,15)));
}
