// Regressions for the audited study and reference edge cases.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const W = require('../../src/js/worksheet.js');
const P = require('../../src/js/plans.js');
const T = require('../../src/js/tehillim.js');
const J = require('../../src/js/journal.js');
globalThis.IYUN_DAF_SEARCH = require('../../src/js/daf-search.js');
const R = require('../../src/js/refcheck.js');
let checks = 0;
function check(name, fn) { fn(); checks++; console.log('ok '+name); }
check('answer follows option identity',()=> {
  const q = W.cleanQuestion({type:'choice',text:'Which?',options:['','Correct','Wrong'],correct:1});
  assert.equal(W.answerLine(q),'A. Correct');
  assert.equal(W.cleanQuestion({type:'choice',text:'x',options:['','a','b'],correct:0}).correct,-1);
});
const p = {id:'p',tractate:'Berakhot',from:'2a',start:'2026-12-21',perDay:3,skipShabbat:true};
check('duplicate amudim counted once',()=>assert.equal(P.standing(p,12,['2a','2a'],'2026-12-21').done,1));
check('catch-up does not count days before start',()=>assert.equal(P.catchUpPace(p,12,[],'2026-12-14'),3));
check('Tehillim 119 second half deep link',()=>assert.match(T.link(T.forDay(26)),/&seg=97$/));
check('overlong quote cannot be exact',()=> {
  const q = Array(400).fill('בראשית').join(' ');
  assert.equal(R.compare(q,q).status,'exact');
  assert.equal(R.compare(q+' שונה',q).status,'too-long');
  assert.deepEqual(R.findElsewhere([{dafEn:'2a',gemara:q}],q+' שונה'),[]);
});
check('journal uses own tag keys',()=> {
  const tags = J.tagCounts([{tags:['constructor','__proto__','normal']}]);
  assert.equal(tags.length,3);
  assert(tags.every(x=>x.count===1));
});
check('legal groups fragment exists',()=>assert.match(fs.readFileSync(new URL('../../src/pages/terms.html',import.meta.url),'utf8'),/id="groups"/));
const nodes = {};
function node(){return {textContent:'',children:[],handlers:{},appendChild(n){this.children.push(n)},addEventListener(k,f){this.handlers[k]=f}};}
const doc = {getElementById(id){return nodes[id]??=node()},createElement:node,createTextNode:t=>({textContent:t})};
const pending = {};
// use the real resolver so this race exercises the canonical place and layer fields used by the page
const window = { IYUN_REFCHECK: R };
for (const file of ['catalog', 'daf-jump', 'book-cite', 'ref-resolver']) {
  const source = fs.readFileSync(new URL('../../src/js/' + file + '.js', import.meta.url), 'utf8');
  vm.runInNewContext(source, { window });
}
function fetchMock(url){if(url==='texts/names.json')return Promise.resolve({ok:true,json:async()=>({dafs:{Shabbat:'a',Eruvin:'b'}})});return new Promise(ok=>pending[url]=ok);}
vm.runInNewContext(fs.readFileSync(new URL('../../src/js/refcheck-page.js',import.meta.url),'utf8'),{window,document:doc,fetch:fetchMock});
function submit(ref,quote){doc.getElementById('rc-ref').value=ref;doc.getElementById('rc-quote').value=quote;nodes['rc-form'].handlers.submit({preventDefault(){}});}
async function tick(){for(let i=0;i<20;i++)await Promise.resolve();}
submit('Shabbat 2a','אב גד');await tick();submit('Eruvin 2a','אב גד');await tick();
const response={ok:true,json:async()=>({dapim:[{dafEn:'2a',gemara:'אב גד'}],sources:{}})};
pending['texts/daf/b.json'](response);await tick();pending['texts/daf/a.json'](response);await tick();
check('older response cannot replace newer result',()=>assert.equal(nodes['rc-where'].textContent,'Checked Eruvin 2a.'));

// Full collections must not silently discard old or new work.
const stores = [
  [J,1000,i=>({id:'j'+i,date:'2026-12-14',text:'Entry '+i})],
  [require('../../src/js/chiddush.js'),200,i=>({id:'c'+i,title:'Idea '+i})],
  [W,40,i=>({id:'w'+i,title:'Sheet '+i})],
  [require('../../src/js/lesson.js'),40,i=>({id:'l'+i,title:'Lesson '+i})],
  [require('../../src/js/bechina.js'),30,i=>({id:'e'+i,name:'Exam '+i,date:'2026-12-14'})],
];
for (const [api,cap,make] of stores) check(api.KEY+' preserves work at capacity',()=> {
  let raw=JSON.stringify(Array.from({length:cap},(_,i)=>make(i)));
  const storage={getItem:()=>raw,setItem:(k,v)=>{raw=v}};
  const before=raw;
  assert.equal(api.save(storage,make(cap),100),null);
  assert.equal(raw,before);
  assert(api.save(storage,make(0),101));
  assert.equal(api.load(storage).length,cap);
  raw=JSON.stringify(Array.from({length:cap+1},(_,i)=>make(i)));
  assert(api.save(storage,make(0),102));
  assert.equal(api.load(storage).length,cap+1);
});

check('word removal does not claim success on blocked storage',()=> {
  const words=require('../../src/js/words.js');
  const raw=JSON.stringify([{id:'w',head:'a',form:'a',at:1}]);
  const st=words.store({getItem:()=>raw,setItem:()=>{throw Error('blocked')}});
  assert.equal(st.remove('w'),false);
  assert.equal(st.list().length,1);
  assert.doesNotThrow(()=>words.csv([{head:'a',form:'a',at:'bad'}]));
});
check('new cards respect server length limits',()=> {
  const C=require('../../src/js/chazarah.js');
  let raw=null;
  const z=C.create({storage:{getItem:()=>raw,setItem:(k,v)=>{raw=v}}});
  assert.throws(()=>z.addManual('x'.repeat(601),'answer'),/not saved/);
  assert.throws(()=>z.addManual('question','x'.repeat(2101)),/not saved/);
  assert.equal(raw,null);
  assert(z.addManual('x'.repeat(600),'x'.repeat(2100)).added);
});


const swStores=new Map();
const swCaches={async open(name){if(!swStores.has(name))swStores.set(name,new Map());const m=swStores.get(name);return {async match(req){return m.get(req.url||req)?.clone()},async put(req,res){m.set(req.url||req,res.clone())},async delete(req){return m.delete(req.url||req)},async keys(){return [...m.keys()]}}}};
let netStatus=404, offline=false, calls=0;
const swOn={};
const sw={self:{registration:{scope:'https://iyun.test/'},addEventListener(type,fn){swOn[type]=fn},skipWaiting:async()=>{},clients:{claim:async()=>{}}},caches:swCaches,fetch:async()=>{calls++;if(offline)throw Error('offline');return new Response(netStatus===200?'new':'missing',{status:netStatus})},Response,URL,location:{origin:'https://iyun.test'},clearTimeout(){},setTimeout(){}};
vm.createContext(sw);
vm.runInContext(fs.readFileSync(new URL('../../sw.js',import.meta.url),'utf8'),sw);
const req={url:'https://iyun.test/texts/b/test.json'};
const pack=await swCaches.open('iyun-packs');
await pack.put(req,new Response('old'));
const gone=await sw.networkFirst(req,sw.TEXTS,60,true);
const withdrawn=await pack.match(req);
check('online withdrawal overrides and invalidates saved pack',()=>{assert.equal(gone.status,404);assert.equal(calls,1);assert.equal(withdrawn,undefined)});
await pack.put(req,new Response('saved'));
offline=true;
const savedText=await (await sw.networkFirst(req,sw.TEXTS,60,true)).text();
check('offline pack remains a fallback',()=>assert.equal(savedText,'saved'));
const backup='https://iyun.test/pack-rollback/bytes/'+encodeURIComponent(req.url);
const journal='https://iyun.test/pack-rollback/manifest.json';
await pack.put(backup,new Response('committed'));
await pack.put(req,new Response('uncommitted'));
await pack.put(journal,new Response(JSON.stringify({version:1,entries:[{url:req.url,existed:true}]})));
const duringSave=await (await sw.networkFirst(req,sw.TEXTS,60,true)).text();
check('offline reads use committed backup while a save is unfinished',()=>assert.equal(duringSave,'committed'));
offline=false;netStatus=410;
await sw.networkFirst(req,sw.TEXTS,60,true);
const backupGone=await pack.match(backup);
check('online withdrawal deletes rollback backup as well',()=>assert.equal(backupGone,undefined));
offline=true;
const blocked=await sw.networkFirst(req,sw.TEXTS,60,true);
check('a withdrawn backup is not served offline',()=>assert.equal(blocked.type,'error'));
await pack.delete(journal);
offline=false;netStatus=200;
const freshText=await (await sw.networkFirst(req,sw.TEXTS,60,true)).text();
check('connected reading uses fresh text',()=>assert.equal(freshText,'new'));

check('private flowcharts are refused by sync API',()=> {
  const K=require('../../worker/state-keys.js');
  assert.equal(K.isSyncKey('iyun.workspace.flow.v1'),false);
  assert.equal(K.isSyncKey('iyun.chazarah.v1'),true);
});
const catalogWindow={};
vm.runInNewContext(fs.readFileSync(new URL('../../src/js/catalog.js',import.meta.url),'utf8'),{window:catalogWindow});
check('traditional titles preserve canonical catalog and search aliases',()=> {
  const D=catalogWindow.IYUN_DISPLAY;
  assert.equal(D.title('Genesis'),'Bereishis');
  assert.equal(D.title('Tosafot on Genesis'),'Tosafos on Bereishis');
  assert.equal(D.title('Jerusalem Talmud Berakhot'),'Yerushalmi Berachos');
  assert.equal(D.title('unknown edition'),'unknown edition');
  assert(D.terms('Bereishit').includes('Genesis'));
  assert(D.terms('Berakhot').includes('Berachos'));
  assert(catalogWindow.IYUN_CATALOG.Tanach.some(g=>g.books.includes('Bereishit')));
});
vm.runInNewContext(fs.readFileSync(new URL('../../src/js/catalog-directories.js',import.meta.url),'utf8'),{window:catalogWindow});
check('Rambam directory uses traditional labels without changing edition keys',()=> {
  const D=catalogWindow.IYUN_DISPLAY;
  const sections=catalogWindow.IYUN_DIRECTORIES['Halacha|Popular|Mishneh Torah'];
  assert.equal(sections.length,88);
  const pending='Mishneh Torah, Overview of Mishneh Torah Contents';
  assert.equal(D.title(pending),pending);
  for(const canonical of sections.filter(x=>x!==pending)){
    assert.notEqual(D.title(canonical),canonical);
    assert(D.names(canonical).includes(canonical));
    assert(D.names(canonical).includes('Rambam '+D.title(canonical)));
  }
  assert(D.terms('Mishnah Berakhot').includes('Mishnah Brachot'));
  assert.equal(D.title('Mishneh Torah, Kings and Wars'),'Hilchos Melachim u\'Milchamoseihem');
});
check('distinct card content cannot be rejected as the same legacy hash',()=> {
  const C=require('../../src/js/chazarah.js');
  let raw=null;
  const z=C.create({storage:{getItem:()=>raw,setItem:(k,v)=>{raw=v}}});
  assert(z.addManual('Ab','First').added);
  assert(z.addManual('BA','Second').added);
  assert(z.addManual('Ab','Different answer').added);
  assert(!z.addManual('Ab','First').added);
  assert.equal(Object.keys(z.load().cards).length,3);
});
// which caches activation removes, what a failed install does, and where search files are kept (BUG-15, BUG-16, BUG-26)
const run=type=>{let done;swOn[type]({waitUntil:p=>{done=p}});return done};
const names=new Set(['shell-v1-old','texts-v1-old','search-v1-old',sw.SHELL,sw.TEXTS,sw.SEARCH,sw.PACKS,'someone-elses-cache','shell-fonts']);
const open=swCaches.open;
swCaches.keys=async()=>[...names];
swCaches.delete=async name=>names.delete(name);
await run('activate');
check('activation removes only this site\'s old caches',()=>assert.deepEqual([...names].sort(),[sw.SHELL,sw.TEXTS,sw.SEARCH,sw.PACKS,'someone-elses-cache','shell-fonts'].sort()));
const installWithout=async missing=>{let skipped=false;sw.self.skipWaiting=async()=>{skipped=true};swCaches.open=async()=>({add:async u=>{if(u===missing)throw Error('404 '+u)}});let failed=false;await run('install').catch(()=>{failed=true});swCaches.open=open;return {failed,skipped}};
const noScript=await installWithout('gemara.js'), noIndex=await installWithout('texts/names.json');
check('a missing required file stops the new worker from taking over',()=>assert.deepEqual(noScript,{failed:true,skipped:false}));
check('a missing optional file does not',()=>assert.deepEqual(noIndex,{failed:false,skipped:true}));
const usedCache=async path=>{const used=[];swCaches.open=async name=>{used.push(name);return {match:async()=>undefined,put:async()=>{},keys:async()=>[],delete:async()=>true}};let answer;swOn.fetch({request:{method:'GET',url:'https://iyun.test'+path,mode:'cors'},respondWith:p=>{answer=p}});await answer;swCaches.open=open;return used[0]};
const searchUsed=[await usedCache('/texts/search/manifest.json'),await usedCache('/texts/search-en/manifest.json'),await usedCache('/texts/search/abc/w.json'),await usedCache('/texts/search-en/abc/w.json')];
check('search files in both languages go to the capped search cache',()=>assert.deepEqual(searchUsed,Array(4).fill(sw.SEARCH)));
// a failed index request is tried again on the next amud (BUG-14)
let tries=0;const listed=[],on={};
const el=()=>({children:[],hidden:true,replaceChildren(){this.children=[]},appendChild(c){this.children.push(c)}});
const box=el(), list=el();
const mc={document:{getElementById:id=>id==='moreComm'?box:list,createElement:()=>el()},window:{IYUN_TRACTATE:'Berakhot',addEventListener:(t,f)=>{on[t]=f}},fetch:async()=>{tries++;return tries===1?{ok:false}:{ok:true,json:async()=>({Berakhot:[{t:'Rashba on Berakhot',a:'2a,3a'}]})}}};
vm.runInNewContext(fs.readFileSync(new URL('../../src/js/reader-more-commentaries.js',import.meta.url),'utf8'),mc);
const settle=()=>new Promise(r=>setImmediate(()=>setImmediate(r)));
on['iyun:daf']({detail:{daf:'2a'}});await settle();listed.push(list.children.length);
on['iyun:daf']({detail:{daf:'3a'}});await settle();listed.push(list.children.length);
check('the commentary index is asked for again after a failure',()=>assert.deepEqual([tries,listed,box.hidden],[2,[0,1],false]));
console.log(checks+' audit regressions passed');
