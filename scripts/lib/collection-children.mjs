export function expandCollectionChildren(names, queries) {
  const entries = [];
  for (const parent of queries || []) {
    const collection = names?.[parent.q];
    if (!collection?.collection || !Array.isArray(collection.children)) continue;
    for (const child of collection.children) {
      // The parent name lookup can return a collection with exact child titles, but those
      // child titles are not necessarily separate API queries. Pin the exact index title.
      if (!names[child] || names[child].missing) names[child] = { title: child, ref: child };
      entries.push({
        cat: parent.cat,
        group: parent.group,
        name: child,
        q: child,
      });
    }
  }
  return entries;
}
