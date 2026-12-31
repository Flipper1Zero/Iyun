// where the numbered comments of a section stand, the Sma's comment 3 on a siman is seldom on se'if 3
// the export marks the place of each in the text it is on, <i data-commentator="Me'irat Einayim" data-order="3">, and the build strips the marks with the other tags
const sections = (node) => (Array.isArray(node) ? node : node && Array.isArray(node['']) ? node[''] : null);
const SPELLED = { 'Pithei Teshuva': 'Pitchei Teshuva' };
// these count their comments through the section too, and nothing in the export says which line each is on, tests/unit/comment-places-test.mjs looks for others
const BY_SECTION = [
  /^(Yachin|Boaz) on /,
  /^(Kaf HaChayim|Rabbi Akiva Eiger|Chokhmat Shlomo|Haggahot Imrei Barukh|Kessef HaKodashim|Mateh Yehonatan|Chatam Sofer) on Shulchan Arukh, /,
  /^Beur HaRadal on Pirkei DeRabbi Eliezer$/,
  /^Notes and Corrections on Midrash Lekach Tov on Esther$/,
  /^Notes by Rabbi Yehoshua Hartman on /,
  /^Haggahot of Radal on Sefer HaParnas$/,
  /^Haggahot (Chadashot|Rabbeinu Peretz) on Sefer Mitzvot Katan$/,
];

// commentator -> section -> number of the comment -> line of the text, the first mark counts when a number is marked twice
export function marksOf(text) {
  const out = new Map();
  (sections(text) || []).forEach((lines, s) => (Array.isArray(lines) ? lines : []).forEach((line, l) => {
    if (typeof line !== 'string') return;
    for (const [tag] of line.matchAll(/<i\s[^>]*data-commentator[^>]*>/g)) {
      const who = /data-commentator="([^"]+)"/.exec(tag)?.[1], order = Number(/data-order="(\d+)"/.exec(tag)?.[1]);
      if (!who || !order) continue;
      const name = SPELLED[who] || who;
      if (!out.has(name)) out.set(name, []);
      const at = ((out.get(name))[s] ??= []);
      at[order - 1] ??= l;
    }
  }));
  return out;
}

// for each comment of each section its line, null when it has no mark, or 'section' when none of them has a known line, or null when the comments are numbered like the lines
export function commentPlaces(title, base, he, marks) {
  const list = sections(he);
  if (!list) return null;
  const at = marks && (marks.get(title.slice(0, -(' on ' + base).length)) || marks.get(title));
  if (at) {
    let all = 0, placed = 0, beyond = 0, same = 0, slots = 0;
    const places = list.map((comments, s) => (Array.isArray(comments) ? comments : []).map((c, k) => {
      const line = at[s]?.[k] ?? null;
      if (c && c.length) { all++; if (line !== null) placed++; }
      return line;
    }));
    at.forEach((lines, s) => (beyond += Math.max(0, lines.length - (places[s]?.length || 0))));
    // an entry for every line, filled only where the line has a mark, is already numbered like the lines, as the glosses on the minor tractates are
    list.forEach((comments, s) => {
      const lines = new Set(at[s] || []), entries = Array.isArray(comments) ? comments : [];
      for (let k = 0; k < Math.max(entries.length, ...[...lines].map((x) => x + 1)); k++) { slots++; if (!!entries[k]?.length === lines.has(k)) same++; }
    });
    if (same >= slots * 0.95) return null;
    // more marks than comments means that the marks count something else than these entries
    if (all && placed >= all / 2 && beyond <= all / 50) return places;
  }
  return BY_SECTION.some((x) => x.test(title)) ? 'section' : null;
}
