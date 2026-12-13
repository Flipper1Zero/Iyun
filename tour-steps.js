// the tour registry: chapters register their steps here, each step points at a real element by data-tour, text is plain and says only what the page does today, a chapter for a tool is added when that tool is built and checked, not before
(function (root) {
  'use strict';
  var chapters = root.IYUN_TOUR_STEPS || {};
  chapters.home = {
    title: 'The home page',
    steps: [
      {
        id: 'search',
        target: 'search',
        title: 'Search',
        text: 'Type a sefer, a daf such as Berakhot 2a, or a Hebrew phrase. A result opens the text itself.',
      },
      {
        id: 'daily',
        target: 'daily',
        title: 'Limud Yomi',
        text: 'Today’s Mishnah, Daf Yomi and parasha, worked out from the calendar built into the site.',
      },
      {
        id: 'library',
        target: 'library',
        title: 'Sefarim',
        text: 'Browse the library by category. A title with no text on the site is shown as not available, not hidden.',
      },
      {
        id: 'tools',
        target: 'tools',
        title: 'Study tools',
        text: 'Chazarah, Word Lab, the learning journal and the other study tools are listed here.',
      },
    ],
  };
  chapters.gemara = {
    title: 'The daf reader',
    steps: [
      {
        id: 'text',
        target: 'text',
        title: 'The text',
        text: 'This is the Gemara. Tap a word to see it in the dictionary where the site has one, or select words to copy, share, make a note or highlight.',
      },
      {
        id: 'daf-jump',
        target: 'daf-jump',
        title: 'Go to a daf',
        text: 'This button opens the daf jump. Type a daf such as 46a, or press j.',
      },
      {
        id: 'search',
        target: 'search',
        title: 'Search',
        text: 'Search this tractate, or all tractates. The shortcut is Ctrl+K, or Cmd+K on a Mac.',
      },
      {
        id: 'translation',
        target: 'translation',
        title: 'Translation',
        text: 'The strip at the bottom shows the translation of the phrase being read, and says when it is a draft that has not been reviewed.',
      },
      {
        id: 'markup',
        target: 'markup',
        title: 'Markup bar',
        text: 'This button opens and closes the markup bar for the colours of the argument.',
      },
      {
        id: 'reading-mode',
        target: 'reading-mode',
        title: 'Reading mode',
        text: 'Reading mode shows the Gemara at a readable size, with Rashi and Tosafot below.',
      },
      {
        id: 'learned',
        target: 'learned',
        title: 'Learned',
        text: 'Mark an amud as learned to keep track of your progress. The tour does not mark anything.',
      },
      {
        id: 'language',
        target: 'language',
        title: 'Interface language',
        text: 'This opens a choice of interface language. The text of the daf does not change.',
      },
      {
        id: 'controls',
        target: 'controls',
        title: 'Control Center',
        text: 'The Control Center holds daf navigation, printing and other reading settings.',
      },
    ],
  };
  root.IYUN_TOUR_STEPS = chapters;
})(typeof window !== 'undefined' ? window : globalThis);
