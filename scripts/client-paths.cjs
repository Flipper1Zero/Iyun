'use strict';

const path = require('node:path');
const sourceRoot = path.resolve(__dirname, '..');
const styleFiles = Object.freeze([
  'book-layout.css',
  'book.css',
  'common.css',
  'compare.css',
  'cosmos.css',
  'daf-yomi.css',
  'embed.css',
  'flowchart.css',
  'gemara.css',
  'home.css',
  'iyun.css',
  'lexicon.css',
  'pages.css',
  'phrase-notes.css',
  'reader-iy.css',
  'reader-library.css',
  'reader-panes.css',
  'review-chip.css',
  'review.css',
  'shiur-pointer.css',
  'shiur-room.css',
  'styles.css',
  'tools.css',
  'write.css',
]);

// keep published paths flat, b/c installed readers and cached offline packs use these urls
function clientPath(root, rel) {
  const name = rel.replace(/^\//, '');
  if (path.resolve(root) === sourceRoot && styleFiles.includes(name))
    return path.join(root, 'src', 'styles', name);
  return path.join(root, rel);
}

module.exports = { clientPath, styleFiles };
