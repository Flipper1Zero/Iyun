// the argument palette and the empty default marks, which every tractate's reader needs
// daf-data.js (Berakhot, 1.6 MB) defines the same two lines; every other tractate loads only this file, so a phone is not sent Berakhot to read Shabbat
// scripts/daf-load-test.mjs fails when the two files disagree, so a change to the palette goes in both

window.IYUN_PALETTE = {
 "name": "Shakla v'Tarya",
 "categories": [
  {
   "id": "statement",
   "label": "Statement",
   "color": "#3FABFF", "fill": "#B9E5FF"
  },
  {
   "id": "proof",
   "label": "Proof",
   "color": "#EB6500", "fill": "#FFC9A1"
  },
  {
   "id": "attack",
   "label": "Attack",
   "color": "#F03E1D", "fill": "#FFB3B8"
  },
  {
   "id": "defense",
   "label": "Defense",
   "color": "#4DD509", "fill": "#A9FF7F"
  },
  {
   "id": "question",
   "label": "Question",
   "color": "#EDCB00", "fill": "#FFF35F"
  },
  {
   "id": "answer",
   "label": "Answer",
   "color": "#A752F2", "fill": "#DDC8FF"
  }
 ]
};

// Other dapim get their default marks from annotations/*.json (see daf-loader.js).
window.IYUN_DEFAULT_MARKS = {};
