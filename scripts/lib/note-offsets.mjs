// the export leaves out the empty halachot at the head of these chapters, so every note in them stood beside an earlier halacha than the one it quotes
// chapter: [halachot left out, halachot the export has], found by the opening words of all the notes, tests/unit/tosefta-lieberman-test.mjs checks each chapter
export const NOTE_OFFSETS = {
  "Brief Commentary on Shabbat": { 11: [3, 15] },
  "Brief Commentary on Sukkah": { 4: [2, 25] },
  "Brief Commentary on Yevamot": { 6: [1, 7] },
  "Brief Commentary on Ketubot": { 4: [2, 16], 9: [1, 6] },
  "Brief Commentary on Nedarim": { 4: [2, 6] },
  "Brief Commentary on Nazir": { 3: [2, 16] },
  "Brief Commentary on Sotah": { 4: [1, 13], 5: [5, 7], 7: [1, 22], 10: [4, 5], 11: [1, 18], 14: [2, 7] },
  "Brief Commentary on Gittin": { 2: [1, 11], 5: [2, 10] },
  "Brief Commentary on Kiddushin": { 4: [2, 13] },
  "Brief Commentary on Bava Kamma": { 3: [1, 6], 6: [3, 18], 7: [1, 22], 8: [1, 18], 9: [2, 29] },
  "Brief Commentary on Bava Metzia": { 3: [1, 27], 4: [1, 24], 10: [1, 10], 11: [1, 36] },
  "Brief Commentary on Bava Batra": { 2: [1, 15], 8: [2, 16] },
  "Masoret HaTosefta on Shabbat": { 7: [1, 23] },
  "Masoret HaTosefta on Eruvin": { 5: [1, 25] },
  "Masoret HaTosefta on Yevamot": { 6: [1, 7] },
  "Masoret HaTosefta on Bava Kamma": { 3: [1, 6], 4: [1, 9] },
};
// a chapter of another length was changed at the source and may already be right, so it stops the build instead of being moved twice
export function placeNotes(title, he) {
  const chapters = NOTE_OFFSETS[title];
  if (!chapters) return he;
  const out = he.slice();
  for (const [chapter, [missing, length]] of Object.entries(chapters)) {
    if (!Array.isArray(he[chapter - 1]) || he[chapter - 1].length !== length) throw Error(title + ' ' + chapter + ' changed at the source, check its halachot again');
    out[chapter - 1] = Array.from({ length: missing }, () => []).concat(he[chapter - 1]);
  }
  return out;
}
