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

const pageFiles = Object.freeze([
  'about.html',
  'account.html',
  'bechina.html',
  'board.html',
  'book.html',
  'changelog.html',
  'chavruta.html',
  'chazarah.html',
  'chiddush.html',
  'compare.html',
  'contact.html',
  'daf-yomi.html',
  'flowchart.html',
  'gemara.html',
  'glossary.html',
  'index.html',
  'journal.html',
  'lesson.html',
  'letters.html',
  'markup.html',
  'notes.html',
  'plans.html',
  'present.html',
  'privacy.html',
  'refcheck.html',
  'reference.html',
  'review.html',
  'selftest.html',
  'sheet.html',
  'tehillim.html',
  'terms.html',
  'tools.html',
  'verbs.html',
  'wordlab.html',
  'worksheet.html',
  'write.html',
]);

// keep published paths flat, b/c installed readers and cached offline packs use these urls
function clientPath(root, rel) {
  const name = rel.replace(/^\//, '');
  if (path.resolve(root) === sourceRoot) {
    if (styleFiles.includes(name)) return path.join(root, 'src', 'styles', name);
    if (pageFiles.includes(name)) return path.join(root, 'src', 'pages', name);
  }
  return path.join(root, rel);
}

module.exports = { clientPath, styleFiles, pageFiles };
