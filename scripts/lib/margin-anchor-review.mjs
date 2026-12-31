// A single identical word is not strong enough to disambiguate repeated
// Gemara phrases. For staged imports, require a unique surrounding context
// and contiguous exact alignment in the normalized token arrays.
export function uniqueContextAnchor(source,target,sourceIndex,targetIndex,radius=2) {
  if (!Number.isInteger(sourceIndex)||!Number.isInteger(targetIndex)||sourceIndex<0||targetIndex<0||
      sourceIndex>=source.length||targetIndex>=target.length||!source[sourceIndex]||source[sourceIndex]!==target[targetIndex]) return false;
  const left=Math.min(radius,sourceIndex);
  const right=Math.min(radius,source.length-sourceIndex-1);
  if(left+right<radius||targetIndex<left||targetIndex+right>=target.length) return false;
  const context=source.slice(sourceIndex-left,sourceIndex+right+1);
  const matchesAt=(i)=> context.every((word,j)=>target[i+j]===word);
  if(!matchesAt(targetIndex-left)) return false;
  let matches=0;
  for(let i=0;i+context.length<=target.length;i++) if(matchesAt(i)&&++matches>1) return false;
  return matches===1;
}
