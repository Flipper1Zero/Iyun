// transient fetch failures are retryable without losing shared in-flight requests
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../../src/js/library.js', import.meta.url),'utf8');
const calls=new Map(), failures=new Map();
const names={names:{},books:{Example:'example',Split:'split'},commentaries:{}};
const data={
 'texts/names.json':names,
 'texts/b/example.json':{he:[['one']],en:[['one']]},
 'texts/b/split.json':{parts:['part']},
 'texts/b/part.json':{he:[['part']],en:[['part']]},
 'texts/related/example.json':{'1':[]}
};
const window={};
const fetch=async url=>{
  calls.set(url,(calls.get(url)||0)+1);
  if(failures.has(url)){const status=failures.get(url);failures.delete(url);return {ok:false,status};}
  const found=Object.hasOwn(data,url);
  return {ok:found,status:found?200:404,json:async()=>data[url]};
};
vm.runInNewContext(source,{window,fetch});
const lib=window.IYUN_LIB;
failures.set('texts/names.json',503);
await assert.rejects(lib.load());
await Promise.all([lib.load(),lib.load()]);
assert.equal(calls.get('texts/names.json'),2);
failures.set('texts/b/example.json',503);
const rejected=await Promise.allSettled([lib.book('Example'),lib.book('Example')]);
assert.ok(rejected.every(r=>r.status==='rejected'));
const [a,b]=await Promise.all([lib.book('Example'),lib.book('Example')]);
assert.equal(a,b);
assert.equal(calls.get('texts/b/example.json'),2);
await lib.book('Example');
assert.equal(calls.get('texts/b/example.json'),2);
const rec=await lib.book('Split'),item={pk:[0],all:true};
failures.set('texts/b/part.json',503);
await assert.rejects(lib.section(rec,item));
const section=await lib.section(rec,item);
assert.equal(section.he.join(' '),'part');
assert.equal(section.en.join(' '),'part');
assert.equal(calls.get('texts/b/part.json'),2);
failures.set('texts/related/example.json',503);
await assert.rejects(lib.related('Example'));
assert.ok(await lib.related('Example'));
assert.equal(calls.get('texts/related/example.json'),2);
assert.equal(await lib.related('Split'),null);
assert.equal(await lib.related('Split'),null);
assert.equal(calls.get('texts/related/split.json'),1);
console.log('Library cache: failure recovery, concurrent deduplication and 404 behavior passed');
