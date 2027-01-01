// the text a commentary is on, read from its title: Rashi on Genesis is on Genesis
// the printed glosses on the Rif are named like commentaries on the tractate (Hagahot Chavot Yair on Berakhot), but their pages are the Rif's pages, put beside the Gemara they would open at the wrong daf
const RIF_GLOSS = /^Hagahot (?:HaBach|Chavot Yair|MeAlfas Yashan) on (?:Rif )?(.+)$/;
const RIF_NAMES = { Taanit: "Ta'anit", Menachot: 'Halakhot Ketanot (Menachot)' };
// Lieberman's notes on the Tosefta name only the tractate too, and follow the chapters and halachot of his own edition
const LIEBERMAN = /^(?:Brief Commentary|Masoret HaTosefta|Variants|Tosefta Kifshutah) on (.+)$/;
// the export writes these two names with a small letter in the commentaries
const SPELLED = {
  'Mishneh Torah, The Sanhedrin and the Penalties within their Jurisdiction': 'Mishneh Torah, The Sanhedrin and the Penalties within Their Jurisdiction',
  'Mishneh Torah, Vessels of the Sanctuary and Those who Serve Therein': 'Mishneh Torah, Vessels of the Sanctuary and Those Who Serve Therein',
};
export function baseOf(title) {
  const tosefta = LIEBERMAN.exec(title);
  if (tosefta) return 'Tosefta ' + tosefta[1] + ' (Lieberman)';
  const gloss = RIF_GLOSS.exec(title);
  if (gloss) return 'Rif ' + (RIF_NAMES[gloss[1]] || gloss[1]);
  const m = /^(.+?) on (.+)$/.exec(title);
  return m ? SPELLED[m[2]] || m[2] : '';
}
