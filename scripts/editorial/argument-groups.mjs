// groups a daf's ranges into arguments from the sequence of their roles alone, so the reader can tint the rest of the exchange that is being read
// this is a machine rule, not a reading of the sugya: a group is only labelled when it holds at least two ranges and at most MAX_GROUP, anything else is left unlabelled instead of guessed
export const MAX_GROUP = 12;
// opens a new group: a statement that follows anything but a statement, or a question that follows a resolved exchange (an answer or a defense)
export function startsGroup(prev, cat) {
  if (!prev) return true;
  if (cat === 'statement') return prev !== 'statement';
  if (cat === 'question') return prev === 'answer' || prev === 'defense';
  return false;
}
// returns one label (or null) per range, a1, a2, ... counted per daf
export function deriveArguments(ranges) {
  const groups = [];
  ranges.forEach((r, i) => {
    if (startsGroup(i ? ranges[i - 1].cat : null, r.cat)) groups.push([]);
    groups[groups.length - 1].push(i);
  });
  const labels = ranges.map(() => null);
  let n = 0;
  for (const g of groups) {
    if (g.length < 2 || g.length > MAX_GROUP) continue;
    n++;
    for (const i of g) labels[i] = 'a' + n;
  }
  return labels;
}
