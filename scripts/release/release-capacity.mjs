// Measure the same raw and gzip bytes the uploader will use.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {validateRelease} from '../../worker/release-store.js';
import {createHash} from 'node:crypto';
const root='dist',files=[],gzip=/\.(html|css|js|json|svg|txt|xml|webmanifest)$/i;
let rawBytes=0,storedBytes=0,maxRaw=0,maxStored=0,largest='';
function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())walk(p);else if(e.isFile()){
 const name=path.relative(root,p).split(path.sep).join('/'),raw=fs.readFileSync(p),stored=gzip.test(name)?zlib.gzipSync(raw,{level:9}):raw;
 rawBytes+=raw.length;storedBytes+=stored.length;if(raw.length>maxRaw){maxRaw=raw.length;largest=name;}maxStored=Math.max(maxStored,stored.length);
 files.push({path:name,bytes:raw.length,sha256:createHash('sha256').update(raw).digest('hex')});
}else throw Error('Unexpected file '+p);}}
walk(root);files.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
const rights=JSON.parse(fs.readFileSync('dist/texts/rights-manifest.json','utf8'));if(!rights.production)throw Error('Production distribution required');
const body={schema:1,policy:rights.policy,files},manifest={...body,release:createHash('sha256').update(JSON.stringify(body)).digest('hex')};
await validateRelease(manifest);
const manifestBytes=Buffer.byteLength(JSON.stringify(manifest));
if(Math.max(maxStored,manifestBytes)>32*1024*1024+64*1024)throw Error('Release exceeds upload limit');
console.log('Release capacity: '+JSON.stringify({files:files.length,rawBytes,storedBytes,manifestBytes,maxRaw,maxStored,largest,minimumFileHeads:files.length,minimumFileWrites:files.length,minimumListingPages:Math.ceil(files.length/1000),retentionBytesPerRelease:storedBytes+manifestBytes,additionalPointerReadPerPublicRequest:1}));
