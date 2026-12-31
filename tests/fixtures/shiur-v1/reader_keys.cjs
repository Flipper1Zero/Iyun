// What Iyun's own reader calls every word. Uses Iyun's own code (tokenKeys, textHash), not a copy of it.
//   node reader_keys.cjs "<library title>" 48a 48b   (IYUN = a built copy of Iyun)
const fs=require('fs'),path=require('path'),vm=require('vm'),crypto=require('crypto');
function pages(iyun,title,want){const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'),run=(f,w)=>{const c={window:w,console};c.self=w;vm.createContext(c);vm.runInContext(fs.readFileSync(f,'utf8'),c);return c},first=(...a)=>a.find(f=>fs.existsSync(f));
 const w={},A=(run(first(iyun+'/src/js/annotation-data.js',iyun+'/dist/js/annotation-data.js'),w),w.IYUN_ANNOTATION);if(!A)throw Error('Iyun has no IYUN_ANNOTATION');
 const slug=title.toLowerCase().replace(/ /g,'-'),dir=iyun+'/dist/texts/daf/',n=fs.readdirSync(dir).filter(f=>new RegExp('^'+slug+'-[0-9a-f]{6}\\.json$').test(f)||f===slug+'.json')[0];let file,all;
 if(n){file=dir+n;all=JSON.parse(fs.readFileSync(file)).dapim}else{file=first(iyun+'/src/js/daf-data.js',iyun+'/dist/js/daf-data.js');const d={};const c=run(file,d);all=Object.values(d).find(v=>Array.isArray(v)&&v[0]&&v[0].dafEn)||Object.values(d).map(v=>v&&v.dapim).find(Array.isArray)}
 if(!all)throw Error('no daf pages for '+title);
 return want.map(p=>{const d=all.find(x=>x.dafEn===p);if(!d)throw Error('Iyun has no '+title+' '+p);const keys=A.tokenKeys(d),m=(d.mishnah||'').trim()?d.mishnah.trim().split(/\s+/):[],g=(d.gemara||'').trim()?d.gemara.trim().split(/\s+/):[],nm=keys.filter(k=>k[0]==='m').length,left=m.slice(m.length-nm).concat(g);return{page:p,file:path.basename(file),sha256:sha(file),textHash:A.textHash(d),textSha256:crypto.createHash('sha256').update((d.mishnah||'')+'\n'+(d.gemara||'')).digest('hex'),m:nm,g:keys.length-nm,opening:m.length>nm?m[0]:null,words:Object.fromEntries(keys.map((k,i)=>[k,left[i]]))}})}
module.exports={pages};if(require.main===module)console.log(JSON.stringify(pages(process.env.IYUN,process.argv[2],process.argv.slice(3))));
