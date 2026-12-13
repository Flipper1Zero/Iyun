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
  root.IYUN_TOUR_STEPS = chapters;
})(typeof window !== 'undefined' ? window : globalThis);
