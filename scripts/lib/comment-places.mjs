// where the numbered comments of a section stand, the Sma's comment 3 on a siman is seldom on se'if 3
// the export marks the place of each in the text it is on, <i data-commentator="Me'irat Einayim" data-order="3">, and the build strips the marks with the other tags
const sections = (node) => (Array.isArray(node) ? node : node && Array.isArray(node['']) ? node[''] : null);
// commentaries whose title does not name the text they are on
export const UNNAMED_BASE = { 'Shulchan Arukh, Orach Chayim': ['Magen Avraham', 'Mishnah Berurah'], 'Shulchan Arukh, Even HaEzer': ['Beit Shmuel', 'Chelkat Mechokek'] };
const SPELLED = { 'Pithei Teshuva': 'Pitchei Teshuva' };
// these count their comments through the section too, and nothing in the export says which line each is on, tests/unit/comment-places-test.mjs looks for others
const BY_SECTION = [
  /^(Yachin|Boaz) on /,
  /^(Kaf HaChayim|Rabbi Akiva Eiger|Chokhmat Shlomo|Haggahot Imrei Barukh|Kessef HaKodashim|Mateh Yehonatan|Chatam Sofer) on Shulchan Arukh, /,
  /^Turei Zahav on Shulchan Arukh, Choshen Mishpat$/,
  /^Beur HaRadal on Pirkei DeRabbi Eliezer$/,
  /^Notes and Corrections on Midrash Lekach Tov on Esther$/,
  /^Notes by Rabbi Yehoshua Hartman on /,
  /^Haggahot of Radal on Sefer HaParnas$/,
  /^Haggahot (Chadashot|Rabbeinu Peretz) on Sefer Mitzvot Katan$/,
];

const LETTERS = 'אבגדהוזחטיכלמנסעפצקרשת', VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 200, 300, 400];
const FINALS = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };
function labelNumber(label) {
  const bare = (label || '').replace(/[^\dא-ת]/g, '').replace(/[ךםןףץ]/g, (x) => FINALS[x]);
  if (/^\d+$/.test(bare)) return Number(bare);
  return /^[א-ת]+$/.test(bare) ? [...bare].reduce((n, x) => n + VALUES[LETTERS.indexOf(x)], 0) : 0;
}

// commentator -> section -> { at: number of the comment -> line of the text, marked: the lines that have a mark, order: the line of every mark as they come }
// some marks have the number only in the label, and the first mark counts when a number is marked twice
export function marksOf(text) {
  const out = new Map();
  (sections(text) || []).forEach((lines, s) => (Array.isArray(lines) ? lines : []).forEach((line, l) => {
    if (typeof line !== 'string') return;
    for (const [tag] of line.matchAll(/<i\s[^>]*data-commentator[^>]*>/g)) {
      // eight marks of the Mishnah Berurah lack the first quote
      const who = /data-commentator="?([^"]+)"/.exec(tag)?.[1];
      const label = /data-label="([^"]*)"/.exec(tag)?.[1], given = Number(/data-order="(\d+)"/.exec(tag)?.[1]);
      const order = given || labelNumber(label);
      if (!who || !order) continue;
      const name = SPELLED[who] || who;
      if (!out.has(name)) out.set(name, []);
      const found = ((out.get(name))[s] ??= { at: [], marked: new Set(), order: [] });
      found.at[order - 1] ??= l;
      found.marked.add(l);
      found.order.push(l);
      if (!given && /[א-ת]/.test(label)) found.lettered = true;
    }
  }));
  return out;
}

// for each comment of each section its line, null when it has no mark, or 'section' when none of them has a known line, or null when the comments are numbered like the lines
export function commentPlaces(title, base, he, marks) {
  const list = sections(he);
  if (!list) return null;
  const found = marks && marks.get(UNNAMED_BASE[base]?.includes(title) ? title : title.slice(0, -(' on ' + base).length));
  if (found) {
    let all = 0, placed = 0, beyond = 0, same = 0, slots = 0;
    const places = list.map((node, s) => {
      const comments = Array.isArray(node) ? node : [], { at = [], marked = new Set(), order = [], lettered } = found[s] || {};
      // where the marks skip a number, 1 to 5 and then 7 to 50 for 49 comments, they belong to the comments in their order
      // the letters of the Mishnah Berurah follow the comments only where there are as many of them, one split comment moves all after it. elsewhere a comment goes by the letter it opens with
      // a number printed twice for two comments, siman 85 of the Beit Shmuel has two 9s, would move all after it, there the marks go in their order too
      const used = Object.values(at), lines = used.length === comments.length ? used : order.length === comments.length ? order : lettered ? comments.map((c) => at[labelNumber(/^\s*\(([^)]*)\)/.exec([c].flat(9)[0] || '')?.[1]) - 1]) : at;
      beyond += Math.max(0, lines.length - comments.length);
      for (let k = 0; k < Math.max(comments.length, ...[...marked].map((x) => x + 1)); k++) {
        slots++;
        if (!!comments[k]?.length === marked.has(k)) same++;
      }
      return comments.map((c, k) => {
        const line = lines[k] ?? null;
        if (c && c.length) { all++; if (line !== null) placed++; }
        return line;
      });
    });
    // an entry for every line, filled only where the line has a mark, is already numbered like the lines, as the glosses on the minor tractates are
    if (same >= slots * 0.95) return null;
    // more marks than comments means that the marks count something else than these entries
    if (all && placed >= all / 2 && beyond <= all / 50) return places;
  }
  return BY_SECTION.some((x) => x.test(title)) ? 'section' : null;
}

// the outline labels every list on the Talmud by daf, also a book by chapter, whose third chapter would then stand on 2a
// no tractate has a daf 1, so a 1a or 1b in the outline is a first chapter or siman. two books have nothing in their first ones, so the Rosh and the Korban Netanel on it are named
const isDaf = (id) => /^\d+[ab]$/.test(id);
export const byDaf = (title, ids) => ids.some(isDaf) && !ids.includes('1a') && !ids.includes('1b') && !/^(Rosh|Korban Netanel) on /.test(title);

// a commentary on a tractate of the Bavli. Rashi and Tosafot have a list for each line, the Ritva and most others count their comments through the daf
// the glosses on the Rif count through its page, and the export marks the line of only some of them
export function dafPlaces(title, baseIds, ids, he) {
  if (/^Hagahot (HaBach|Chavot Yair|MeAlfas Yashan) on /.test(title)) return 'section';
  if (!baseIds.some(isDaf) || baseIds.includes('1a')) return null;
  // a book with an introduction numbers its main part, "Text, 3" is the third list, which is 2a
  const labels = ids.map((id) => id.replace(/^Text, (\d+)$/, (_, n) => Math.ceil(n / 2) + (n % 2 ? 'a' : 'b')));
  const list = sections(he);
  if (!list || !byDaf(title, labels)) return 'apart';
  return list.some((daf) => Array.isArray(daf) && daf.some(Array.isArray)) ? null : 'section';
}
