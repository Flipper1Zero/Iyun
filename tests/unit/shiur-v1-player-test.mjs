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
async function setup(allowed, bundle=synthetic){
  const elements=Object.fromEntries(ids.map(k=>[k,new Element()]));
  elements.player.hidden=true;
  const document={getElementById:k=>elements[k],createElement:t=>new Element(t),
    createTextNode:t=>new Element('#text',t),addEventListener(){},visibilityState:'visible'};
  const window={IYUN_SHIUR:helper,addEventListener(){}};
  const calls=[];
  const fetch=async(url)=>{
    calls.push(url);
    if(url.endsWith('/status'))return{ok:allowed,json:async()=>({enabled:true,preview:true,synthetic:true,originalAvailable:false})};
    if(url.endsWith('/shiur.json'))return{ok:true,json:async()=>bundle};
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
function mediaSeekEvents(){e.audio.seeking=true;e.audio.emit('seeking');e.audio.seeking=false;e.audio.emit('seeked');}
function seek(t){e.audio.currentTime=t;mediaSeekEvents();}
function current(container){
 const walk=n=>[...(n.classList.contains('is-current')?[n]:[]),...n.children.flatMap(walk)];
 return walk(container);
}
seek(4.2);
check('ornamental null key not highlighted',current(e['source-pieces']).length===0);
seek(4.6);
check('one source snippet word highlighted by actual timing',current(e['source-pieces']).length===1);
function descendants(container){return [container,...container.children.flatMap(descendants)];}
function findText(container,tag,value){return descendants(container).find(n=>n.tag===tag&&n.textContent===value);}
function explanation(container){const sections=descendants(container).filter(n=>n.tag==='section'&&n.children.some(c=>c.tag==='h5'&&c.textContent==='What it means'));return sections.length?{textContent:sections.map(n=>n.textContent).join(' ')}:undefined;}
function transcriptText(container){
  const i=container.children.findIndex(n=>n.tag==='h5'&&n.textContent==='Transcript');
  return i>=0?container.children[i+1].textContent:'';
}
seek(16.1);
e['lost-button'].emit('click');
const help=e['help-content'];
check("I'm lost shows current Hebrew and translation",/מִשָּׁעָה/.test(help.textContent)&&/From the time the priests go in to eat/.test(help.textContent));
check("I'm lost preserves an open question and hides incomplete computer explanation",
  /still open/.test(explanation(help).textContent)&&!/From the time the priests go in to eat/.test(explanation(help).textContent));
check('help transcript and computer-generated meaning are separated', !!findText(help,'h5','Transcript')&&/Computer-generated explanations. No rabbi has checked them./.test(explanation(help).textContent));
check("earlier steps retain their kind and Hear it control",!!findText(help,'h6','A question')&&!!findText(help,'button','Hear it'));
findText(help,'button','Hear it').emit('click');
check('Hear it starts at earlier mapped clean time',e.audio.currentTime===4&&!e.audio.paused);
e['return-button'].emit('click');
check('return restores position after Hear it',e.audio.currentTime===16.1&&e.audio.paused);
seek(16.8);
e['evidence-button'].emit('click');
check('incomplete evidence shows completed word not future speech',/Mishaah/.test(transcriptText(help))&&!/shehakohanim/.test(transcriptText(help))&&/still in progress/.test(help.textContent));
check('incomplete evidence shows exact Gemara and location immediately',/Berakhot 2a · segment 0 · words 5–8/.test(help.textContent)&&/מִשָּׁעָה/.test(help.textContent)&&/From the time the priests go in to eat/.test(help.textContent));
check('incomplete evidence does not show future computer meaning',!/From the time the priests go in to eat/.test(explanation(help).textContent));
e['last-button'].emit('click');
check('last 20 seconds original range includes cut and no future answer',/original timeline/.test(help.textContent)&&/seconds were skipped/.test(help.textContent)&&!/priests go in/.test(explanation(help).textContent));
check('last 20 seconds meaning is labeled separately',!!findText(help,'h5','Transcript')&&/Computer-generated explanations. No rabbi has checked them./.test(explanation(help).textContent));
findText(help,'button','Hear the previous 20 seconds of clean sound').emit('click');
const cleanSection=descendants(help).find(n=>n.tag==='section'&&n.children.some(c=>c.tag==='h5'&&c.textContent==='Clean replay evidence'));
check('clean replay has separate transcript and labeled meaning',!!findText(cleanSection,'h5','Transcript')&&/No rabbi has checked them./.test(explanation(cleanSection).textContent)&&!/priests go in/.test(explanation(cleanSection).textContent));
e['return-button'].emit('click');
check('return restores prior clean time',e.audio.currentTime===16.8&&e.audio.paused);
seek(18.6);
e['evidence-button'].emit('click');
check('completed evidence exposes exact sample source location',/Berakhot 2a · segment 0 · words 5–8/.test(help.textContent));
check('completed reading translation is only in Gemara excerpt, not AI meaning',
  /From the time the priests go in to eat/.test(help.textContent)&&
  !/From the time the priests go in to eat/.test(explanation(help).textContent)&&
  /Mishaah/.test(transcriptText(help)));
seek(19.1);
e['lost-button'].emit('click');
check('answered state only after phrase',/answered/.test(explanation(help).textContent));
// A second replay can begin from another playback position; the return
// destination is the pre-replay location, not the intermediate playhead.
e['last-button'].emit('click');
check('completed reading lines stay in replay excerpts, not AI meaning',
  /From when do we read Shema in the evenings\?/.test(help.textContent)&&
  /From the time the priests go in to eat/.test(help.textContent)&&
  !/From when do we read Shema in the evenings\?|From the time the priests go in to eat/.test(explanation(help).textContent)&&
  /Mishaah/.test(transcriptText(help)));
findText(help,'button','Hear the previous 20 seconds of clean sound').emit('click');
const finishedClean=descendants(help).find(n=>n.tag==='section'&&n.children.some(c=>c.tag==='h5'&&c.textContent==='Clean replay evidence'));
check('clean replay separates completed readings from AI meaning',
  /From when do we read Shema in the evenings\?/.test(finishedClean.textContent)&&
  /From the time the priests go in to eat/.test(finishedClean.textContent)&&
  !/From when do we read Shema in the evenings\?|From the time the priests go in to eat/.test(explanation(finishedClean).textContent));
seek(8);
e['last-button'].emit('click');
e['return-button'].emit('click');
check('repeated last replay returns to original 19.1, not intermediate 8',e.audio.currentTime===19.1&&e.audio.paused);
seek(19.1);
e['lost-button'].emit('click');
findText(help,'button','Hear it').emit('click');
check('earlier Hear it begins at clean 4',e.audio.currentTime===4);
e['last-button'].emit('click');
e['return-button'].emit('click');
check('last replay after earlier Hear it still returns to 19.1',e.audio.currentTime===19.1&&e.audio.paused);
// A bounded replay should preserve Return even when a timeupdate passes
// its exact end and another timeupdate is delivered after the automatic pause.
seek(19.1);
e['last-button'].emit('click');
mediaSeekEvents(); // Programmatic seek to the replay start.
check('programmatic replay seek does not clear Return',!e['return-button'].hidden);
e.audio.currentTime=19.32;e.audio.emit('timeupdate');
check('replay stops on overshoot without clearing Return',e.audio.paused&&!e['return-button'].hidden);
e.audio.emit('timeupdate');
check('timeupdate after automatic pause preserves Return',!e['return-button'].hidden);
e['return-button'].emit('click');
check('overshoot Return goes back to exact original saved place',e.audio.currentTime===19.1&&e.audio.paused);
// Actual continued ordinary playback beyond the old place abandons it.
e['last-button'].emit('click');mediaSeekEvents();
e.audio.currentTime=19.32;e.audio.emit('timeupdate');
await e.audio.play();e.audio.emit('play');
e.audio.currentTime=20.2;e.audio.emit('timeupdate');
check('continued ordinary playback beyond old place clears Return',e['return-button'].hidden);
e['last-button'].emit('click');mediaSeekEvents();
e['return-button'].emit('click');
check('after continued playback a new replay returns to 20.2',e.audio.currentTime===20.2&&e.audio.paused);
// Native scrubbing past the saved place cancels the active bounded replay.
seek(19.1);
e['last-button'].emit('click');mediaSeekEvents();
seek(21.2);
check('deliberate seek past place while replay active clears Return',e['return-button'].hidden);
check('deliberate seek past place cancels replay rather than auto-pausing',!e.audio.paused);
e['last-button'].emit('click');mediaSeekEvents();
e['return-button'].emit('click');
check('after deliberate seek a new replay returns to 21.2',e.audio.currentTime===21.2&&e.audio.paused);
// Natural media EOF may deliver ended while paused, without a final
// non-paused timeupdate. Bounded replay EOF must still preserve Return.
seek(24.9);
e['last-button'].emit('click');mediaSeekEvents();
e.audio.currentTime=25;e.audio.pause();e.audio.emit('ended');
check('bounded replay reaching natural media end preserves Return',!e['return-button'].hidden);
e.audio.emit('timeupdate');
check('paused timeupdate after replay EOF preserves Return',!e['return-button'].hidden);
e['return-button'].emit('click');
check('return after replay EOF restores saved place',e.audio.currentTime===24.9);
e['last-button'].emit('click');mediaSeekEvents();
e.audio.currentTime=24.91;e.audio.emit('timeupdate');
check('bounded replay stopping just before EOF preserves Return',e.audio.paused&&!e['return-button'].hidden);
await e.audio.play();e.audio.emit('play');
e.audio.currentTime=25;e.audio.pause();e.audio.emit('ended');
check('ordinary resumed listening ending while paused clears Return',e['return-button'].hidden);
// Clone synthetic fixture in memory only; no new real recording or frozen data.
const provenance=structuredClone(synthetic), prior=provenance.lost[4].path[0];
provenance.lost[4].path.push(
  {...prior,kind:'Translation',by:'translation',say:provenance.text.pieces[0].en},
  {...prior,kind:'Follow-up',by:'computer',say:'Synthetic computer-labelled follow-up.'},
  {...prior,kind:'Person',by:'person',say:'Synthetic human-labelled remark.'},
  {...prior,kind:'Translation again',by:'translation',say:provenance.text.pieces[1].en}
);
provenance.lost[4].just.push('l4');
const prov=(await setup(true,provenance)).elements;
prov.audio.currentTime=19.1;prov.audio.emit('seeked');prov['lost-button'].emit('click');
const provHelp=prov['help-content'];
const translation=descendants(provHelp).find(n=>n.tag==='section'&&n.children.some(c=>c.tag==='h5'&&c.textContent==='Translation of the text'));
const human=descendants(provHelp).find(n=>n.tag==='section'&&n.children.some(c=>c.tag==='h5'&&c.textContent==='Human explanation'));
check('translation path provenance is separate from computer meaning',
  !!translation&&/From when do we read Shema in the evenings\?/.test(translation.textContent)&&
  !/From when do we read Shema in the evenings\?|From the time the priests go in to eat/.test(explanation(provHelp).textContent)&&
  /The Mishnah asks/.test(explanation(provHelp).textContent));
check('person path provenance is separate without implying rabbinic review',
  !!human&&/Synthetic human-labelled remark./.test(human.textContent)&&/no rabbinic review is implied/.test(human.textContent)&&
  !/Synthetic human-labelled remark./.test(explanation(provHelp).textContent));
const mixedOrder=provHelp.children.filter(n=>n.tag==='section').map(n=>n.children.find(c=>c.tag==='h5')?.textContent);
check('mixed provenance groups preserve chronological path order',
  JSON.stringify(mixedOrder)===JSON.stringify(['What it means','Translation of the text','What it means','Human explanation','Translation of the text','What it means']));
const returned=structuredClone(synthetic);
returned.lost[3].now.wentBack=true;
const back=(await setup(true,returned)).elements;
back.audio.currentTime=16.1;back.audio.emit('seeked');back['lost-button'].emit('click');
check('wentBack is reported for a cloned synthetic card',/We went back to this part of the text/.test(back['help-content'].textContent));
e.audio.emit('error');
check('audio error hides and clears authorized content',e.player.hidden&&e.transcript.textContent===''&&e['help-content'].textContent==='');
console.log('All deterministic player assertions passed.');
