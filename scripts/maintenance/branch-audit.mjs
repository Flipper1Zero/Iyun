// report historical branch disposition; no mutation, no remote credentials required
import { execFileSync } from 'node:child_process';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:32*1024*1024}).trim();
if(git('rev-parse','--is-shallow-repository')!=='false') throw Error('Full checkout required');
const main='refs/remotes/origin/main';
const rows=git('for-each-ref','--format=%(refname) %(objectname)','refs/remotes/origin').split('\n').filter(Boolean);
const results=[];
for(const line of rows){
  const [ref,sha]=line.split(' ');
  if(ref===main||ref.endsWith('/HEAD')) continue;
  const [behind,ahead]=git('rev-list','--left-right','--count',main+'...'+sha).split(/\s+/).map(Number);
  const unique=git('rev-list',main+'..'+sha).split('\n').filter(Boolean);
  // patch equivalence catches identical cherry-picks, not semantic equivalents or squash merges
  const cherry=ahead?git('cherry',main,sha).split('\n').filter(Boolean):[];
  results.push({ref,sha,behind,ahead,unique,patchEquivalent:cherry.filter(l=>l.startsWith('- ')).map(l=>l.slice(2)),disposition:ahead===0?'contained; verify not active before retirement':'preserve; inspect unique patches and approvals'});
}
console.log(JSON.stringify({main:git('rev-parse',main),branches:results,distinctUniqueCommits:new Set(results.flatMap(r=>r.unique)).size},null,2));
