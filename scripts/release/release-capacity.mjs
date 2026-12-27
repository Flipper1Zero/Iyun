// Measure the same raw and gzip bytes the uploader will use.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {validateRelease} from '../../worker/release-store.js';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const MAX_FILE_COUNT=20000, MAX_RELEASE_BYTES=512*1024*1024;
function positiveLimit(value, fallback, label) {
  if (value == null || value === '') return fallback;
  if (!/^\d+$/.test(String(value)) || !Number.isSafeInteger(Number(value)) || Number(value)<=0)
    throw Error('Invalid '+label);
  return Number(value);
}
export function checkReleaseBudget({files,retentionBytesPerRelease}, env=process.env) {
  const maxFiles=positiveLimit(env.IYUN_RELEASE_MAX_FILES,MAX_FILE_COUNT,'IYUN_RELEASE_MAX_FILES');
  const maxBytes=positiveLimit(env.IYUN_RELEASE_MAX_BYTES,MAX_RELEASE_BYTES,'IYUN_RELEASE_MAX_BYTES');
  if (!Number.isSafeInteger(files)||files<1||!Number.isSafeInteger(retentionBytesPerRelease)||retentionBytesPerRelease<1)
    throw Error('Invalid release capacity');
  if (files>maxFiles||retentionBytesPerRelease>maxBytes)
    throw Error('Release budget exceeded: '+files+'/'+maxFiles+' files, '+retentionBytesPerRelease+'/'+maxBytes+' bytes');
  return {maxFiles,maxBytes};
}
async function measure(root='dist'){
const files=[],gzip=/\.(html|css|js|json|svg|txt|xml|webmanifest|wasm|onnx)$/i;
let rawBytes=0,storedBytes=0,maxRaw=0,maxStored=0,largest='';
function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())walk(p);else if(e.isFile()){
 const name=path.relative(root,p).split(path.sep).join('/'),raw=fs.readFileSync(p),stored=gzip.test(name)?zlib.gzipSync(raw,{level:9}):raw;
 rawBytes+=raw.length;storedBytes+=stored.length;if(raw.length>maxRaw){maxRaw=raw.length;largest=name;}maxStored=Math.max(maxStored,stored.length);
 files.push({path:name,bytes:raw.length,sha256:createHash('sha256').update(raw).digest('hex')});
}else throw Error('Unexpected file '+p);}}
walk(root);files.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
const rights=JSON.parse(fs.readFileSync(path.join(root,'texts','rights-manifest.json'),'utf8'));if(!rights.production)throw Error('Production distribution required');
const body={schema:1,policy:rights.policy,files},manifest={...body,release:createHash('sha256').update(JSON.stringify(body)).digest('hex')};
await validateRelease(manifest);
const manifestBytes=Buffer.byteLength(JSON.stringify(manifest));
if(Math.max(maxStored,manifestBytes)>32*1024*1024+64*1024)throw Error('Release exceeds upload limit');
const count=files.length, minimumListingPages=Math.ceil(count/1000);
const report={files:count,rawBytes,storedBytes,manifestBytes,maxRaw,maxStored,largest,
 minimumFileHeads:count,minimumFileWrites:count,minimumListingPages,
 retentionBytesPerRelease:storedBytes+manifestBytes,additionalPointerReadPerPublicRequest:1,
 // Fresh release only; excludes retries, cold manifest loads, extra denied-path probes and marker reads.
 minimumWorkerRequestsForFreshRelease:3*count+3,
 minimumR2ClassAWritesAndListsForFreshRelease:count+3+minimumListingPages,
 minimumR2ClassBFileAndPointerReadsForFreshRelease:3*count};
return {...report,...checkReleaseBudget(report)};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
 console.log('Release capacity: '+JSON.stringify(await measure(process.argv[2]||'dist')));
}
