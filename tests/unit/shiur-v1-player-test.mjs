// Deterministic DOM-event harness for preview behavior. Browser/layout and real
// server access tests are separate. Only the frozen synthetic sample is read.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const fixture=path.join(root,'tests/fixtures/shiur-v1');
const req=createRequire(import.meta.url);
const helper=req(path.join(fixture,'iyun-shiur.js'));
const synthetic=JSON.parse(readFileSync(path.join(fixture,'sample/shiur.json')));
const script=readFileSync(path.join(root,'src/private/shiur-v1/player.js'),'utf8');
class Element {
  constructor(tag='div',value='') {
    this.tag=tag;this.children=[];this._text=value;this.hidden=false;
    this.attrs={};this.handlers={};this.classes=new Set();this.paused=true;
    this.currentTime=0;
    const classes=this.classes;
    this.classList={contains:k=>classes.has(k),toggle:(k,v)=>{ if(v)classes.add(k);else classes.delete(k); }};
  }
  get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
  set textContent(x){this._text=String(x);this.children=[];}
  set className(x){this.classes.clear();x.split(/\s+/).forEach(c=>this.classes.add(c));}
  append(x){this.children.push(x);}
  replaceChildren(){this.children=[];this._text='';}
  setAttribute(k,v){this.attrs[k]=v;}
  removeAttribute(k){delete this.attrs[k];delete this[k];}
  addEventListener(k,fn){(this.handlers[k]??=[]).push(fn);}
  emit(k){for(const f of this.handlers[k]??[])f({type:k});}
  focus(){}
  pause(){this.paused=true;}
  play(){this.paused=false;return Promise.resolve();}
  load(){}
}
const ids=['preview-status','player','audio','position','recording-title','cuts','explanation','explanation-he',
  'source-pieces','source-version','transcript','evidence-button','lost-button','last-button','return-button','close-help',
  'help','help-title','help-content'];
async function setup(allowed){
  const elements=Object.fromEntries(ids.map(k=>[k,new Element()]));
  elements.player.hidden=true;
  const document={getElementById:k=>elements[k],createElement:t=>new Element(t),
    createTextNode:t=>new Element('#text',t),addEventListener(){},visibilityState:'visible'};
  const window={IYUN_SHIUR:helper,addEventListener(){}};
  const calls=[];
  const fetch=async(url)=>{
    calls.push(url);
    if(url.endsWith('/status'))return{ok:allowed,json:async()=>({enabled:true,preview:true,synthetic:true,originalAvailable:false})};
    if(url.endsWith('/shiur.json'))return{ok:true,json:async()=>synthetic};
    throw Error('unexpected request '+url);
  };
  vm.runInNewContext(script,{window,document,fetch});
  // flush startup promise without timers
  await new Promise(r=>setImmediate(r));
  return{elements,calls};
}
const check=(name,p)=>{assert.ok(p,name);console.log('✓ '+name);};
const denied=await setup(false);
check('denial hides player and makes status request only',denied.elements.player.hidden&&denied.calls.length===1);
const {elements:e,calls}=await setup(true);
check('authorized synthetic sample only',!e.player.hidden&&e['recording-title'].textContent===synthetic.title&&calls.length===2);
check('audio set only to gated route and never autoplayed',e.audio.src==='/api/shiur-v1/sample/clean.wav'&&e.audio.paused);
function seek(t){e.audio.currentTime=t;e.audio.emit('seeked');}
function current(container){
 const walk=n=>[...(n.classList.contains('is-current')?[n]:[]),...n.children.flatMap(walk)];
 return walk(container);
}
seek(4.2);
check('ornamental null key not highlighted',current(e['source-pieces']).length===0);
seek(4.6);
check('one source snippet word highlighted by actual timing',current(e['source-pieces']).length===1);
seek(16.1);
e['lost-button'].emit('click');
check("I'm lost is spoiler-free",/still open/.test(e['help-content'].textContent)&&!/priests go in/.test(e['help-content'].textContent));
e['evidence-button'].emit('click');
check('incomplete evidence hidden',/still in progress/.test(e['help-content'].textContent));
e['last-button'].emit('click');
check('last 20 seconds original range includes cut and no future answer',/original timeline/.test(e['help-content'].textContent)&&/seconds were skipped/.test(e['help-content'].textContent)&&!/priests go in/.test(e['help-content'].textContent));
e['return-button'].emit('click');
check('return restores prior clean time',e.audio.currentTime===16.1&&e.audio.paused);
seek(18.6);
e['evidence-button'].emit('click');
check('evidence exposes exact sample source location',/Berakhot 2a · segment 0 · words 5–8/.test(e['help-content'].textContent));
seek(19.1);
e['lost-button'].emit('click');
check('answered state only after phrase',/answered/.test(e['help-content'].textContent));
e.audio.emit('error');
check('audio error hides and clears authorized content',e.player.hidden&&e.transcript.textContent===''&&e['help-content'].textContent==='');
console.log('All deterministic player assertions passed.');
