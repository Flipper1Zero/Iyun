// writes the shared head metadata (description, canonical, icons, manifest, open graph, twitter) into every page between the <!--meta:start--> and <!--meta:end--> markers, safe to re-run, --check exits 1 if any page is out of date, run: node scripts/build/apply-meta.mjs [--check] SITE_URL, default https://orbitdodge.com, the absolute urls are needed for social previews
import fs from 'node:fs';
import path from 'node:path';
import clientPaths from '../lib/client-paths.cjs';
const { clientPath } = clientPaths;
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const SITE = (process.env.SITE_URL || 'https://orbitdodge.com').replace(/\/$/, '');
const NAME = 'Iyun · Torah study';
const UNOFFICIAL = ' Free and open-source.';
const pages = {
  'index.html': {
    title: 'Iyun',
    desc:
      'Read Tanakh, Mishnah, Talmud, Midrash and halacha in Hebrew with openly licensed translations, commentary and the traditional Vilna daf layout. Notes, study groups and source sheets.' +
      UNOFFICIAL,
  },
  'book.html': {
    title: 'Book reader · Iyun',
    desc:
      'Read a text in Hebrew with a phrase-by-phrase translation where one exists, commentary, find, citations and notes.' +
      UNOFFICIAL,
  },
  'gemara.html': {
    title: 'Daf reader · Iyun',
    desc:
      'Every Bavli tractate in the traditional Vilna page layout: Gemara with Rashi and Tosafos, synced English where available, search, bookmarks and notes.' +
      UNOFFICIAL,
  },
  'contact.html': {
    title: 'Contact · Iyun',
    desc: 'Write to the people who run Iyun: a question, a mistake in a text, a bug, an idea or help with your account.',
  },
  'compare.html': {
    title: 'Compare sefarim · Iyun',
    desc: 'Read two texts side by side, each with its own place in the text.' + UNOFFICIAL,
    noindex: true,
  },
  'markup.html': {
    title: 'Markup · Iyun',
    desc:
      'Color-code words in Bereishit with semantic palettes and see the structure of the passage.' +
      UNOFFICIAL,
  },
  'daf-yomi.html': {
    title: 'Daf Yomi · Iyun',
    desc:
      'Today\u2019s Daf Yomi, the coming week, and what you have and have not learned recently.' +
      UNOFFICIAL,
  },
  'limud-yomi.html': {
    title: 'Daily Learning · Iyun',
    desc:
      'Every daily learning cycle in one place: Daf Yomi, Mishnah Yomi, Rambam, Tehillim, Tanya, Tanakh and more, with the portion for the day and a link into the text.' +
      UNOFFICIAL,
  },
  'write.html': {
    title: 'Write a sheet · Iyun',
    desc: 'Write a source sheet with blocks, headings, lists and quoted passages. Saved in your browser, shared by link, printable.',
    noindex: true,
  },
  'notes.html': {
    title: 'My notes · Iyun',
    desc: 'All the notes you have written while studying, searchable, exportable and shareable as a source sheet.',
    noindex: true,
  },
  'chavruta.html': {
    title: 'Chavruta · Iyun',
    desc:
      'Study with a partner or group: private invite-code groups, live messages, presence and following a member through a text.' +
      UNOFFICIAL,
  },
  'sheet.html': {
    title: 'Source sheet · Iyun',
    desc: 'A shared source sheet.' + UNOFFICIAL,
    noindex: true,
  },
  'letters.html': {
    title: 'Hebrew letters in Rashi script · Iyun',
    desc:
      'Every Hebrew letter in print and in Rashi script side by side, with a line to practice on.' +
      UNOFFICIAL,
  },
  'glossary.html': {
    title: 'Common words in the Gemara · Iyun',
    desc:
      'A starter list of the words and phrases that come back on almost every page of the Gemara, with short meanings.' +
      UNOFFICIAL,
  },
  'sets.html': {
    title: 'Study sets · Iyun',
    desc:
      'Make flashcards from your own list of terms: study them as cards, a learn session, a test or a matching game. Kept in your browser.' +
      UNOFFICIAL,
  },
  'verbs.html': {
    title: 'Verb stems practice · Iyun',
    desc:
      'Practice the seven Hebrew verb stems on real verses of the Hebrew Bible, with the answers from open grammar data.' +
      UNOFFICIAL,
  },
  'chazarah.html': {
    title: 'Chazarah · Iyun',
    desc:
      'Spaced review of what you are learning: your own cards and saved words, scheduled so you see them again just before you forget.' +
      UNOFFICIAL,
  },
  'wordlab.html': {
    title: 'Word Lab · Iyun',
    desc:
      'The words you saved, with their meaning, your own notes and where you met each word, and practice cards in Chazarah.' +
      UNOFFICIAL,
  },
  'refcheck.html': {
    title: 'Check a quotation · Iyun',
    desc:
      'Type where a quotation comes from and paste the words. The page checks whether they are in that daf word for word, only in part, or not at all. No model is used.' +
      UNOFFICIAL,
  },
  'present.html': {
    title: 'Present a shiur · Iyun',
    desc:
      'Show the student copy of a lesson on a screen or projector, one block at a time, with larger text, full screen and keyboard keys. Teacher notes never appear.' +
      UNOFFICIAL,
  },
  'lesson.html': {
    title: 'Shiur builder · Iyun',
    desc:
      'Plan a shiur as an ordered list of sources, notes, questions and activities with times, and print a student copy that leaves out your notes and answers.' +
      UNOFFICIAL,
  },
  'worksheet.html': {
    title: 'Worksheets and tests · Iyun',
    desc:
      'Write your own questions and answer key, then print a worksheet or test. The site writes nothing for you and your worksheets stay on your device.' +
      UNOFFICIAL,
  },
  'selftest.html': {
    title: 'Test yourself · Iyun',
    desc:
      'A short test made from your own cards. You mark your own answers, and the test does not change your review schedule.' +
      UNOFFICIAL,
  },
  'chiddush.html': {
    title: 'Chiddush builder · Iyun',
    desc:
      'Write down a question, the answers you considered and your own idea, one part at a time. Your writing stays on your device.' +
      UNOFFICIAL,
  },
  'board.html': {
    title: 'Teaching board · Iyun',
    desc:
      'A blank board for drawing and short labels while you teach. It stays on your device and the site puts no library text on it.' +
      UNOFFICIAL,
  },
  'bechina.html': {
    title: 'Test preparation · Iyun',
    desc:
      'Name a test, its date and topics, mark how ready each feels, and see a plan that starts with the least ready topics. Your plan stays on your device.' +
      UNOFFICIAL,
  },
  'tehillim.html': {
    title: 'Monthly Tehillim · Iyun',
    desc:
      'Today\'s reading of Tehillim by the usual monthly division, with any day of the Hebrew month. The division is waiting to be confirmed.' +
      UNOFFICIAL,
  },
  'flowchart.html': {
    title: 'Flowcharts · Iyun',
    desc:
      'Draw how an argument moves on a full page, with an outline you can read or print. Your charts stay on your device.' +
      UNOFFICIAL,
  },
  'tools.html': {
    title: 'Study tools · Iyun',
    desc:
      'Every study tool in one place: markup, flowcharts, audio sync, chavruta, notes, media, chaburahs, a journal, test preparation and more.' +
      UNOFFICIAL,
  },
  'journal.html': {
    title: 'Learning journal · Iyun',
    desc:
      'Write a few dated lines about what you learned or wondered, with your own tags, and look back by tag or word. Your writing stays on your device.' +
      UNOFFICIAL,
  },
  'plans.html': {
    title: 'Learning plans · Iyun',
    desc:
      'Choose a tractate, a pace and a start day, and see today\'s portion, the day you would finish and how far ahead or behind you are.' +
      UNOFFICIAL,
  },
  'about.html': {
    title: 'About · Iyun',
    desc:
      'What this site is, what it is not, where the texts come from, and the licenses and credits for every source.' +
      UNOFFICIAL,
  },
  'privacy.html': {
    title: 'Privacy · Iyun',
    desc: 'What this site stores, where, and how to delete it.' + UNOFFICIAL,
  },
  'review.html': {
    title: 'Review the drafts · Iyun',
    desc:
      "Progress on reviewing the machine-assisted Shakla v'Tarya drafts, and how to help check them." +
      UNOFFICIAL,
  },
  'terms.html': {
    title: 'Terms · Iyun',
    desc: 'Terms of use for this independent study site.' + UNOFFICIAL,
  },
};
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
function block(file, p) {
  const url = SITE + (file === 'index.html' ? '/' : '/' + file),
    img = SITE + '/icons/og-image.png',
    alt = 'Torah study: an open book under a star on a night sky';
  const lines = [
    '<meta name="description" content="' + esc(p.desc) + '">',
    p.noindex
      ? '<meta name="robots" content="noindex,follow">'
      : '<meta name="robots" content="index,follow,max-image-preview:large">',
    '<meta name="theme-color" content="#050a31">',
    '<link rel="canonical" href="' + url + '">',
    '<link rel="manifest" href="manifest.webmanifest">',
    '<link rel="icon" href="icons/favicon.svg" type="image/svg+xml">',
    '<link rel="icon" href="icons/favicon-32.png" sizes="32x32" type="image/png">',
    '<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">',
    '<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Iyun">',
    '<meta property="og:type" content="website"><meta property="og:site_name" content="' +
      esc(NAME) +
      '">',
    '<meta property="og:title" content="' +
      esc(p.title) +
      '"><meta property="og:description" content="' +
      esc(p.desc) +
      '">',
    '<meta property="og:url" content="' + url + '"><meta property="og:locale" content="en_US">',
    '<meta property="og:image" content="' +
      img +
      '"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="' +
      esc(alt) +
      '">',
    '<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="' +
      esc(p.title) +
      '"><meta name="twitter:description" content="' +
      esc(p.desc) +
      '">',
    '<meta name="twitter:image" content="' +
      img +
      '"><meta name="twitter:image:alt" content="' +
      esc(alt) +
      '">',
  ];
  return '<!--meta:start-->\n  ' + lines.join('\n  ') + '\n  <!--meta:end-->';
}
let stale = [],
  done = 0;
for (const [file, p] of Object.entries(pages)) {
  const fp = clientPath(root, file);
  if (!fs.existsSync(fp)) continue;
  const src = fs.readFileSync(fp, 'utf8');
  if (!/<!--meta:start-->[\s\S]*?<!--meta:end-->/.test(src)) {
    console.error('no meta markers in', file);
    process.exitCode = 1;
    continue;
  }
  // compare ignoring whitespace, so a code formatter can reflow the block without it looking stale
  const squash = (text) => text.replace(/\s+/g, '').replace(/\/>/g, '>');
  const current = src.match(/<!--meta:start-->[\s\S]*?<!--meta:end-->/)[0];
  const wanted = block(file, p);
  // the <title> follows the same title as the social previews, so a page is named the same everywhere
  const titleTag = '<title>' + esc(p.title) + '</title>';
  const next = src.replace(current, wanted).replace(/<title>[^<]*<\/title>/, titleTag);
  const titleStale = !src.includes(titleTag);
  if (squash(current) !== squash(wanted) || titleStale) {
    stale.push(file);
    if (!process.argv.includes('--check')) fs.writeFileSync(fp, next);
  }
  done++;
}
if (process.argv.includes('--check')) {
  if (stale.length) {
    console.error('Out of date (run: node scripts/build/apply-meta.mjs):', stale.join(', '));
    process.exit(1);
  }
  console.log('meta up to date for', done, 'pages');
} else console.log('meta written for', done, 'pages;', stale.length, 'changed');
