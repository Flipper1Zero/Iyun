// x08/if-042: which annotation files a reviewer may load through the api, only tractate files of draft ranges, never the reviewer registry or the ledger that name people, and never the small count files the public build already ships
const META = new Set(['index.json', 'reviewers.json', 'review-ledger.json', 'review-state.json', 'review-priority.json']);

function isDraftFile(name) {
  return typeof name === 'string' && /^[a-z0-9][a-z0-9-]{0,80}\.json$/.test(name) && !META.has(name);
}

// the r2 key a deploy writes a draft file to, outside every public path so the static handler never serves it
function draftKey(name) {
  return 'private/review/annotations/' + name;
}

module.exports = { isDraftFile, draftKey };
