// the text a commentary is on, read from its title: Rashi on Genesis is on Genesis
// the printed glosses on the Rif are named like commentaries on the tractate (Hagahot Chavot Yair on Berakhot), but their pages are the Rif's pages, put beside the Gemara they would open at the wrong daf
const RIF_GLOSS = /^Hagahot (?:HaBach|Chavot Yair|MeAlfas Yashan) on (?:Rif )?(.+)$/;
const RIF_NAMES = { Taanit: "Ta'anit", Menachot: 'Halakhot Ketanot (Menachot)' };
export function baseOf(title) {
  const gloss = RIF_GLOSS.exec(title);
  if (gloss) return 'Rif ' + (RIF_NAMES[gloss[1]] || gloss[1]);
  const m = /^(.+?) on (.+)$/.exec(title);
  return m ? m[2] : '';
}
