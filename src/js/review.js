// review progress for the shakla v'tarya drafts + the review queue + checking one daf, reads annotations/index.json (scripts/build-annotation-index.mjs makes it) and shows a bar per tractate with its dapim, states: reviewed = a named person signed it off, a = ai checked and agrees (still needs a person), i = ai flagged problems, d = plain draft, m = not drafted, nothing on this page marks a daf reviewed, it only downloads files that the maintainers apply with scripts, same as before
(function () {
  'use strict';
  var $ = function (id) {
    return document.getElementById(id);
  };
  // saved daf links still open the original tools b/c a reviewer may return midway through a daf
  const params = new URLSearchParams(location.search);
  const tools = params.get('mode') === 'daf' || params.has('tractate') || params.has('daf');
  $('libraryProgress').hidden = tools;
  $('dafTools').hidden = !tools;
  if (!tools) {
    $('lib-overallBar').replaceChildren(...bar([['a', 4753], ['m', 596]], true).children);
    window.IYUN_LIB.load().then(showLibrary).catch(function () {
      $('results').textContent = 'The library could not load. Reconnect and reload this page.';
    });
    return;
  }

  function showLibrary(names) {
    // the public catalog decides what can open, the checkpoint only groups titles and records work started
    const titles = new Set(Object.keys(names.books));
    const works = [];
    const commentaries = new Set(Object.values(names.commentaries || {}).flat());
    const list = $('lib-tractates');
    const panel = $('lib-dafList');
    const query = $('query');
    const kind = $('type');
    const status = $('statusFilter');
    const clear = $('clearAll');
    const count = n => n.toLocaleString('en-US');
    const clean = value => value.toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f׳״’'.,-]/g, '')
      .replace(/b(?:e|a)?r(?:a)?(?:ch|kh|k|c)o(?:t|s)/g, 'berakhot')
      .replace(/shabbos/g, 'shabbat').replace(/bereishis/g, 'bereishit').trim();
    function element(tag, cls, text) {
      const node = document.createElement(tag);
      node.className = cls;
      node.textContent = text;
      return node;
    }
    function add(title, group, commentary, started) {
      if (!titles.delete(title)) return;
      const place = window.IYUN_LIB.catalogPlace(title);
      const alias = place?.name || '';
      const name = alias && alias !== title && !commentary ? title + ' (' + alias + ')' : title;
      const search = clean([name, alias, group, place?.group || ''].join(' '));
      const daf = group === 'Talmud Bavli' && !commentary &&
        (title === 'Berakhot' || Object.hasOwn(names.dafs || {}, title));
      const href = daf ? 'gemara.html?tractate=' + encodeURIComponent(title) + '&daf=2a'
        : 'book.html?name=' + encodeURIComponent(title) + '&category=Library';
      works.push({ title, name, group, commentary, started, search, href });
    }
    // 24 library batches at 86af05b92ece374ae91f28cb37f0e18442779ea3, a note or a hold counts once per title, never as approval
    const checkpoint = {
      "Tanach": {
        "texts": [
          "Aderet Eliyahu",
          "Avi Ezer",
          "Beit HaLevi on Torah",
          "Mizrachi",
          "Nachalat Ya'akov",
          "Onkelos Deuteronomy",
          "Onkelos Leviticus",
          "Onkelos Numbers",
          "Riva on Torah",
          "Tevat Gome"
        ],
        "startedTexts": [
          "Amos",
          "Bartenura on Torah",
          "Daniel",
          "Deuteronomy",
          "Ecclesiastes",
          "Esther",
          "Exodus",
          "Ezekiel",
          "Ezra",
          "Genesis",
          "Habakkuk",
          "Haggai",
          "HaKtav VeHaKabalah",
          "Hosea",
          "I Chronicles",
          "I Kings",
          "I Samuel",
          "II Chronicles",
          "II Kings",
          "II Samuel",
          "Isaiah",
          "Jeremiah",
          "Job",
          "Joel",
          "Jonah",
          "Joshua",
          "Judges",
          "Lamentations",
          "Leviticus",
          "Malachi",
          "Micah",
          "Minchat Shai on Torah",
          "Nahum",
          "Nehemiah",
          "Numbers",
          "Obadiah",
          "Onkelos Exodus",
          "Onkelos Genesis",
          "Proverbs",
          "Psalms",
          "Ralbag Beur HaMilot on Torah",
          "Ralbag Esther",
          "Ralbag on Torah",
          "Ralbag Ruth",
          "Rosh David",
          "Rosh on Torah",
          "Ruth",
          "Song of Songs",
          "Tur HaArokh",
          "Zechariah",
          "Zephaniah"
        ],
        "commentaries": [
          "Chavatzelet HaSharon on Daniel",
          "Chelkat Mechokek on Job",
          "Devarim Nichumim on Lamentations",
          "Devarim Tovim on Ecclesiastes",
          "Einei Moshe on Ruth",
          "Ibn Ezra HaKatzar on Exodus",
          "Ibn Ezra on Amos",
          "Ibn Ezra on Esther",
          "Ibn Ezra on Exodus",
          "Ibn Ezra on Ezra",
          "Ibn Ezra on Haggai",
          "Ibn Ezra on Hosea",
          "Ibn Ezra on Job",
          "Ibn Ezra on Joel",
          "Ibn Ezra on Malachi",
          "Ibn Ezra on Micah",
          "Ibn Ezra on Nahum",
          "Ibn Ezra on Nehemiah",
          "Ibn Ezra on Obadiah",
          "Ibn Ezra on Song of Songs",
          "Ibn Ezra on Zechariah",
          "Ibn Ezra on Zephaniah",
          "Malbim Beur Hamilot on Amos",
          "Malbim Beur Hamilot on Ezekiel",
          "Malbim Beur Hamilot on Habakkuk",
          "Malbim Beur Hamilot on Haggai",
          "Malbim Beur Hamilot on Hosea",
          "Malbim Beur Hamilot on Jeremiah",
          "Malbim Beur Hamilot on Job",
          "Malbim Beur Hamilot on Joel",
          "Malbim Beur Hamilot on Malachi",
          "Malbim Beur Hamilot on Micah",
          "Malbim Beur Hamilot on Nahum",
          "Malbim Beur Hamilot on Obadiah",
          "Malbim Beur Hamilot on Proverbs",
          "Malbim Beur Hamilot on Zephaniah",
          "Malbim on Deuteronomy",
          "Malbim on Ezekiel",
          "Malbim on Haggai",
          "Malbim on Hosea",
          "Malbim on I Kings",
          "Malbim on II Chronicles",
          "Malbim on II Kings",
          "Malbim on Joel",
          "Malbim on Joshua",
          "Malbim on Leviticus",
          "Malbim on Nahum",
          "Malbim on Numbers",
          "Masat Moshe on Esther",
          "Mekhir Yayin on Esther",
          "Metzudat David on Amos",
          "Metzudat David on Daniel",
          "Metzudat David on Ezra",
          "Metzudat David on Habakkuk",
          "Metzudat David on Haggai",
          "Metzudat David on II Chronicles",
          "Metzudat David on Job",
          "Metzudat David on Joel",
          "Metzudat David on Malachi",
          "Metzudat David on Nahum",
          "Metzudat David on Zechariah",
          "Metzudat David on Zephaniah",
          "Minchat Shai on Amos",
          "Minchat Shai on Daniel",
          "Minchat Shai on Ecclesiastes",
          "Minchat Shai on Esther",
          "Minchat Shai on Ezekiel",
          "Minchat Shai on Ezra",
          "Minchat Shai on Habakkuk",
          "Minchat Shai on Haggai",
          "Minchat Shai on Hosea",
          "Minchat Shai on I Chronicles",
          "Minchat Shai on I Kings",
          "Minchat Shai on I Samuel",
          "Minchat Shai on II Chronicles",
          "Minchat Shai on II Kings",
          "Minchat Shai on Isaiah",
          "Minchat Shai on Jeremiah",
          "Minchat Shai on Job",
          "Minchat Shai on Joel",
          "Minchat Shai on Jonah",
          "Minchat Shai on Joshua",
          "Minchat Shai on Lamentations",
          "Minchat Shai on Malachi",
          "Minchat Shai on Micah",
          "Minchat Shai on Nahum",
          "Minchat Shai on Nehemiah",
          "Minchat Shai on Obadiah",
          "Minchat Shai on Psalms",
          "Minchat Shai on Ruth",
          "Minchat Shai on Song of Songs",
          "Minchat Shai on Zephaniah",
          "Radak on Psalms",
          "Ralbag on Ecclesiastes",
          "Ralbag on Ezra",
          "Ralbag on I Chronicles",
          "Ralbag on II Chronicles",
          "Ralbag on Job",
          "Ramban on Job",
          "Rashbam on Exodus",
          "Rashi on Deuteronomy",
          "Rashi on Leviticus",
          "Rashi on Numbers",
          "Rashi on Song of Songs",
          "Rav Peninim on Proverbs",
          "Rishon LeTzion on Esther",
          "Rishon LeTzion on I Samuel",
          "Rishon LeTzion on II Samuel",
          "Rishon LeTzion on Isaiah",
          "Rishon LeTzion on Joshua",
          "Rishon LeTzion on Judges",
          "Rishon LeTzion on Lamentations",
          "Rishon LeTzion on Proverbs",
          "Rishon LeTzion on Song of Songs",
          "Romemot El on Psalms",
          "Saadia Gaon on Deuteronomy",
          "Saadia Gaon on Exodus",
          "Saadia Gaon on Numbers",
          "Second Version of Ibn Ezra on Esther",
          "Sforno on Song of Songs",
          "Shoshanat HaAmakim on Song of Songs",
          "Torah Temimah on Ecclesiastes",
          "Torah Temimah on Esther",
          "Torah Temimah on Lamentations",
          "Torah Temimah on Psalms",
          "Torah Temimah on Ruth",
          "Torah Temimah on Song of Songs"
        ],
        "startedCommentaries": [
          "Ibn Ezra on Daniel",
          "Ibn Ezra on Deuteronomy",
          "Ibn Ezra on Ecclesiastes",
          "Ibn Ezra on Genesis",
          "Ibn Ezra on Isaiah",
          "Ibn Ezra on Jonah",
          "Ibn Ezra on Lamentations",
          "Ibn Ezra on Leviticus",
          "Ibn Ezra on Numbers",
          "Ibn Ezra on Proverbs",
          "Ibn Ezra on Ruth",
          "Kli Yakar on Deuteronomy",
          "Kli Yakar on Exodus",
          "Kli Yakar on Genesis",
          "Kli Yakar on Leviticus",
          "Kli Yakar on Numbers",
          "Malbim Beur Hamilot on Isaiah",
          "Malbim on Amos",
          "Malbim on Daniel",
          "Malbim on Esther",
          "Malbim on Exodus",
          "Malbim on Ezra",
          "Malbim on Genesis",
          "Malbim on Habakkuk",
          "Malbim on I Chronicles",
          "Malbim on I Samuel",
          "Malbim on II Samuel",
          "Malbim on Jeremiah",
          "Malbim on Job",
          "Malbim on Jonah",
          "Malbim on Judges",
          "Malbim on Malachi",
          "Malbim on Micah",
          "Malbim on Nehemiah",
          "Malbim on Obadiah",
          "Malbim on Proverbs",
          "Malbim on Psalms",
          "Malbim on Ruth",
          "Malbim on Song of Songs",
          "Malbim on Zechariah",
          "Malbim on Zephaniah",
          "Metzudat David on Ecclesiastes",
          "Metzudat David on Ezekiel",
          "Metzudat David on Hosea",
          "Metzudat David on I Chronicles",
          "Metzudat David on I Kings",
          "Metzudat David on I Samuel",
          "Metzudat David on II Kings",
          "Metzudat David on II Samuel",
          "Metzudat David on Isaiah",
          "Metzudat David on Jeremiah",
          "Metzudat David on Jonah",
          "Metzudat David on Joshua",
          "Metzudat David on Judges",
          "Metzudat David on Micah",
          "Metzudat David on Nehemiah",
          "Metzudat David on Obadiah",
          "Metzudat David on Proverbs",
          "Metzudat David on Psalms",
          "Metzudat David on Song of Songs",
          "Minchat Shai on II Samuel",
          "Minchat Shai on Judges",
          "Minchat Shai on Proverbs",
          "Minchat Shai on Zechariah",
          "Or HaChaim on Deuteronomy",
          "Or HaChaim on Exodus",
          "Or HaChaim on Leviticus",
          "Or HaChaim on Numbers",
          "Rabbeinu Chananel on Deuteronomy",
          "Rabbeinu Chananel on Exodus",
          "Rabbeinu Chananel on Genesis",
          "Rabbeinu Chananel on Leviticus",
          "Rabbeinu Chananel on Numbers",
          "Ralbag on I Kings",
          "Ralbag on I Samuel",
          "Ralbag on II Kings",
          "Ralbag on II Samuel",
          "Ralbag on Joshua",
          "Ralbag on Judges",
          "Ralbag on Nehemiah",
          "Ralbag on Proverbs",
          "Ralbag on Song of Songs",
          "Ramban on Deuteronomy",
          "Ramban on Exodus",
          "Ramban on Genesis",
          "Ramban on Leviticus",
          "Ramban on Numbers",
          "Rashbam on Deuteronomy",
          "Rashbam on Genesis",
          "Rashbam on Leviticus",
          "Rashbam on Numbers",
          "Rashi on Amos",
          "Rashi on Daniel",
          "Rashi on Ecclesiastes",
          "Rashi on Esther",
          "Rashi on Exodus",
          "Rashi on Ezekiel",
          "Rashi on Ezra",
          "Rashi on Genesis",
          "Rashi on Habakkuk",
          "Rashi on Haggai",
          "Rashi on Hosea",
          "Rashi on I Chronicles",
          "Rashi on I Kings",
          "Rashi on I Samuel",
          "Rashi on II Chronicles",
          "Rashi on II Kings",
          "Rashi on II Samuel",
          "Rashi on Isaiah",
          "Rashi on Jeremiah",
          "Rashi on Job",
          "Rashi on Joel",
          "Rashi on Jonah",
          "Rashi on Joshua",
          "Rashi on Judges",
          "Rashi on Lamentations",
          "Rashi on Malachi",
          "Rashi on Micah",
          "Rashi on Nahum",
          "Rashi on Nehemiah",
          "Rashi on Obadiah",
          "Rashi on Proverbs",
          "Rashi on Psalms",
          "Rashi on Ruth",
          "Rashi on Zechariah",
          "Rashi on Zephaniah",
          "Saadia Gaon on Genesis",
          "Sforno on Deuteronomy",
          "Sforno on Exodus",
          "Sforno on Genesis",
          "Sforno on Leviticus",
          "Sforno on Numbers"
        ]
      },
      "Mishnah": {
        "texts": [
          "Bartenura on Mishnah Taanit",
          "Boaz on Mishnah Taanit",
          "Lechem Shamayim, Introduction to Mishnah Commentary",
          "Magen Avot on Avot",
          "Melekhet Shelomoh on Mishnah Taanit",
          "Midrash Shmuel on Avot",
          "Mishnah Arakhin",
          "Mishnah Avodah Zarah",
          "Mishnah Bekhorot",
          "Mishnah Chullin",
          "Mishnah Eduyot",
          "Mishnah Horayot",
          "Mishnah Kelim",
          "Mishnah Keritot",
          "Mishnah Kinnim",
          "Mishnah Makhshirin",
          "Mishnah Makkot",
          "Mishnah Meilah",
          "Mishnah Menachot",
          "Mishnah Middot",
          "Mishnah Mikvaot",
          "Mishnah Negaim",
          "Mishnah Niddah",
          "Mishnah Oholot",
          "Mishnah Oktzin",
          "Mishnah Parah",
          "Mishnah Sanhedrin",
          "Mishnah Shevuot",
          "Mishnah Tahorot",
          "Mishnah Tamid",
          "Mishnah Temurah",
          "Mishnah Tevul Yom",
          "Mishnah Yadayim",
          "Mishnah Zavim",
          "Mishnah Zevachim",
          "Motar Kinnim",
          "Pirkei Avot",
          "Rambam Introduction to Seder Kodashim",
          "Rambam on Mishnah Taanit",
          "Rashash on Mishnah Taanit",
          "Tosafot Yom Tov on Mishnah Taanit",
          "Zeroa Yamin"
        ],
        "startedTexts": [
          "Mishnah Bava Batra",
          "Mishnah Bava Kamma",
          "Mishnah Bava Metzia",
          "Mishnah Beitzah",
          "Mishnah Berakhot",
          "Mishnah Bikkurim",
          "Mishnah Chagigah",
          "Mishnah Challah",
          "Mishnah Demai",
          "Mishnah Eruvin",
          "Mishnah Gittin",
          "Mishnah Ketubot",
          "Mishnah Kiddushin",
          "Mishnah Kilayim",
          "Mishnah Maaser Sheni",
          "Mishnah Maasrot",
          "Mishnah Megillah",
          "Mishnah Moed Katan",
          "Mishnah Nazir",
          "Mishnah Nedarim",
          "Mishnah Orlah",
          "Mishnah Peah",
          "Mishnah Pesachim",
          "Mishnah Rosh Hashanah",
          "Mishnah Shabbat",
          "Mishnah Shekalim",
          "Mishnah Sheviit",
          "Mishnah Sotah",
          "Mishnah Sukkah",
          "Mishnah Ta'anit",
          "Mishnah Terumot",
          "Mishnah Yevamot",
          "Mishnah Yoma",
          "Rambam Introduction to Seder Tahorot",
          "Rambam Introduction to the Mishnah",
          "Tosafot Yom Tov Introduction to the Mishnah",
          "Yachin on Mishnah Taanit"
        ],
        "commentaries": [
          "Bartenura on Mishnah Arakhin",
          "Bartenura on Mishnah Bekhorot",
          "Bartenura on Mishnah Chullin",
          "Bartenura on Mishnah Demai",
          "Bartenura on Mishnah Gittin",
          "Bartenura on Mishnah Kelim",
          "Bartenura on Mishnah Ketubot",
          "Bartenura on Mishnah Kilayim",
          "Bartenura on Mishnah Makhshirin",
          "Bartenura on Mishnah Menachot",
          "Bartenura on Mishnah Nazir",
          "Bartenura on Mishnah Negaim",
          "Bartenura on Mishnah Niddah",
          "Bartenura on Mishnah Oholot",
          "Bartenura on Mishnah Oktzin",
          "Bartenura on Mishnah Parah",
          "Bartenura on Mishnah Sanhedrin",
          "Bartenura on Mishnah Sheviit",
          "Bartenura on Mishnah Tahorot",
          "Bartenura on Mishnah Temurah",
          "Bartenura on Mishnah Tevul Yom",
          "Bartenura on Mishnah Yadayim",
          "Bartenura on Mishnah Yevamot",
          "Bartenura on Mishnah Zavim",
          "Bartenura on Mishnah Zevachim",
          "Boaz on Mishnah Arakhin",
          "Boaz on Mishnah Avodah Zarah",
          "Boaz on Mishnah Bava Batra",
          "Boaz on Mishnah Bava Kamma",
          "Boaz on Mishnah Bava Metzia",
          "Boaz on Mishnah Beitzah",
          "Boaz on Mishnah Bekhorot",
          "Boaz on Mishnah Berakhot",
          "Boaz on Mishnah Bikkurim",
          "Boaz on Mishnah Chagigah",
          "Boaz on Mishnah Challah",
          "Boaz on Mishnah Chullin",
          "Boaz on Mishnah Demai",
          "Boaz on Mishnah Eduyot",
          "Boaz on Mishnah Eruvin",
          "Boaz on Mishnah Gittin",
          "Boaz on Mishnah Horayot",
          "Boaz on Mishnah Kelim",
          "Boaz on Mishnah Keritot",
          "Boaz on Mishnah Ketubot",
          "Boaz on Mishnah Kiddushin",
          "Boaz on Mishnah Kilayim",
          "Boaz on Mishnah Kinnim",
          "Boaz on Mishnah Maaser Sheni",
          "Boaz on Mishnah Maasrot",
          "Boaz on Mishnah Makkot",
          "Boaz on Mishnah Megillah",
          "Boaz on Mishnah Meilah",
          "Boaz on Mishnah Menachot",
          "Boaz on Mishnah Middot",
          "Boaz on Mishnah Mikvaot",
          "Boaz on Mishnah Moed Katan",
          "Boaz on Mishnah Nazir",
          "Boaz on Mishnah Nedarim",
          "Boaz on Mishnah Negaim",
          "Boaz on Mishnah Niddah",
          "Boaz on Mishnah Oholot",
          "Boaz on Mishnah Orlah",
          "Boaz on Mishnah Parah",
          "Boaz on Mishnah Peah",
          "Boaz on Mishnah Pesachim",
          "Boaz on Mishnah Rosh Hashanah",
          "Boaz on Mishnah Sanhedrin",
          "Boaz on Mishnah Shabbat",
          "Boaz on Mishnah Shekalim",
          "Boaz on Mishnah Sheviit",
          "Boaz on Mishnah Shevuot",
          "Boaz on Mishnah Sotah",
          "Boaz on Mishnah Sukkah",
          "Boaz on Mishnah Tahorot",
          "Boaz on Mishnah Tamid",
          "Boaz on Mishnah Temurah",
          "Boaz on Mishnah Terumot",
          "Boaz on Mishnah Yevamot",
          "Boaz on Mishnah Yoma",
          "Boaz on Mishnah Zevachim",
          "Gra on Pirkei Avot",
          "Ikar Tosafot Yom Tov on Mishnah Arakhin",
          "Ikar Tosafot Yom Tov on Mishnah Avodah Zarah",
          "Ikar Tosafot Yom Tov on Mishnah Bava Batra",
          "Ikar Tosafot Yom Tov on Mishnah Bava Kamma",
          "Ikar Tosafot Yom Tov on Mishnah Bava Metzia",
          "Ikar Tosafot Yom Tov on Mishnah Beitzah",
          "Ikar Tosafot Yom Tov on Mishnah Bekhorot",
          "Ikar Tosafot Yom Tov on Mishnah Bikkurim",
          "Ikar Tosafot Yom Tov on Mishnah Chagigah",
          "Ikar Tosafot Yom Tov on Mishnah Challah",
          "Ikar Tosafot Yom Tov on Mishnah Chullin",
          "Ikar Tosafot Yom Tov on Mishnah Demai",
          "Ikar Tosafot Yom Tov on Mishnah Eduyot",
          "Ikar Tosafot Yom Tov on Mishnah Eruvin",
          "Ikar Tosafot Yom Tov on Mishnah Gittin",
          "Ikar Tosafot Yom Tov on Mishnah Horayot",
          "Ikar Tosafot Yom Tov on Mishnah Kelim",
          "Ikar Tosafot Yom Tov on Mishnah Keritot",
          "Ikar Tosafot Yom Tov on Mishnah Ketubot",
          "Ikar Tosafot Yom Tov on Mishnah Kiddushin",
          "Ikar Tosafot Yom Tov on Mishnah Kilayim",
          "Ikar Tosafot Yom Tov on Mishnah Kinnim",
          "Ikar Tosafot Yom Tov on Mishnah Maaser Sheni",
          "Ikar Tosafot Yom Tov on Mishnah Maasrot",
          "Ikar Tosafot Yom Tov on Mishnah Makhshirin",
          "Ikar Tosafot Yom Tov on Mishnah Makkot",
          "Ikar Tosafot Yom Tov on Mishnah Megillah",
          "Ikar Tosafot Yom Tov on Mishnah Meilah",
          "Ikar Tosafot Yom Tov on Mishnah Menachot",
          "Ikar Tosafot Yom Tov on Mishnah Middot",
          "Ikar Tosafot Yom Tov on Mishnah Mikvaot",
          "Ikar Tosafot Yom Tov on Mishnah Moed Katan",
          "Ikar Tosafot Yom Tov on Mishnah Nedarim",
          "Ikar Tosafot Yom Tov on Mishnah Negaim",
          "Ikar Tosafot Yom Tov on Mishnah Niddah",
          "Ikar Tosafot Yom Tov on Mishnah Oholot",
          "Ikar Tosafot Yom Tov on Mishnah Oktzin",
          "Ikar Tosafot Yom Tov on Mishnah Orlah",
          "Ikar Tosafot Yom Tov on Mishnah Parah",
          "Ikar Tosafot Yom Tov on Mishnah Peah",
          "Ikar Tosafot Yom Tov on Mishnah Pesachim",
          "Ikar Tosafot Yom Tov on Mishnah Shabbat",
          "Ikar Tosafot Yom Tov on Mishnah Shekalim",
          "Ikar Tosafot Yom Tov on Mishnah Sheviit",
          "Ikar Tosafot Yom Tov on Mishnah Shevuot",
          "Ikar Tosafot Yom Tov on Mishnah Sukkah",
          "Ikar Tosafot Yom Tov on Mishnah Tahorot",
          "Ikar Tosafot Yom Tov on Mishnah Tamid",
          "Ikar Tosafot Yom Tov on Mishnah Temurah",
          "Ikar Tosafot Yom Tov on Mishnah Terumot",
          "Ikar Tosafot Yom Tov on Mishnah Tevul Yom",
          "Ikar Tosafot Yom Tov on Mishnah Yadayim",
          "Ikar Tosafot Yom Tov on Mishnah Yevamot",
          "Ikar Tosafot Yom Tov on Mishnah Zavim",
          "Ikar Tosafot Yom Tov on Mishnah Zevachim",
          "Lechem Shamayim on Mishnah Arakhin",
          "Lechem Shamayim on Mishnah Avodah Zarah",
          "Lechem Shamayim on Mishnah Bava Batra",
          "Lechem Shamayim on Mishnah Bava Kamma",
          "Lechem Shamayim on Mishnah Bava Metzia",
          "Lechem Shamayim on Mishnah Beitzah",
          "Lechem Shamayim on Mishnah Bekhorot",
          "Lechem Shamayim on Mishnah Berakhot",
          "Lechem Shamayim on Mishnah Bikkurim",
          "Lechem Shamayim on Mishnah Chagigah",
          "Lechem Shamayim on Mishnah Challah",
          "Lechem Shamayim on Mishnah Chullin",
          "Lechem Shamayim on Mishnah Demai",
          "Lechem Shamayim on Mishnah Eduyot",
          "Lechem Shamayim on Mishnah Eruvin",
          "Lechem Shamayim on Mishnah Gittin",
          "Lechem Shamayim on Mishnah Horayot",
          "Lechem Shamayim on Mishnah Kelim",
          "Lechem Shamayim on Mishnah Keritot",
          "Lechem Shamayim on Mishnah Ketubot",
          "Lechem Shamayim on Mishnah Kiddushin",
          "Lechem Shamayim on Mishnah Kilayim",
          "Lechem Shamayim on Mishnah Kinnim",
          "Lechem Shamayim on Mishnah Maaser Sheni",
          "Lechem Shamayim on Mishnah Maasrot",
          "Lechem Shamayim on Mishnah Makhshirin",
          "Lechem Shamayim on Mishnah Makkot",
          "Lechem Shamayim on Mishnah Megillah",
          "Lechem Shamayim on Mishnah Meilah",
          "Lechem Shamayim on Mishnah Menachot",
          "Lechem Shamayim on Mishnah Middot",
          "Lechem Shamayim on Mishnah Mikvaot",
          "Lechem Shamayim on Mishnah Moed Katan",
          "Lechem Shamayim on Mishnah Nazir",
          "Lechem Shamayim on Mishnah Nedarim",
          "Lechem Shamayim on Mishnah Negaim",
          "Lechem Shamayim on Mishnah Niddah",
          "Lechem Shamayim on Mishnah Oholot",
          "Lechem Shamayim on Mishnah Oktzin",
          "Lechem Shamayim on Mishnah Orlah",
          "Lechem Shamayim on Mishnah Parah",
          "Lechem Shamayim on Mishnah Peah",
          "Lechem Shamayim on Mishnah Pesachim",
          "Lechem Shamayim on Mishnah Rosh Hashanah",
          "Lechem Shamayim on Mishnah Sanhedrin",
          "Lechem Shamayim on Mishnah Shabbat",
          "Lechem Shamayim on Mishnah Shekalim",
          "Lechem Shamayim on Mishnah Sheviit",
          "Lechem Shamayim on Mishnah Shevuot",
          "Lechem Shamayim on Mishnah Sotah",
          "Lechem Shamayim on Mishnah Sukkah",
          "Lechem Shamayim on Mishnah Ta'anit",
          "Lechem Shamayim on Mishnah Tahorot",
          "Lechem Shamayim on Mishnah Tamid",
          "Lechem Shamayim on Mishnah Temurah",
          "Lechem Shamayim on Mishnah Terumot",
          "Lechem Shamayim on Mishnah Tevul Yom",
          "Lechem Shamayim on Mishnah Yadayim",
          "Lechem Shamayim on Mishnah Yevamot",
          "Lechem Shamayim on Mishnah Yoma",
          "Lechem Shamayim on Mishnah Zavim",
          "Lechem Shamayim on Mishnah Zevachim",
          "Lechem Shamayim on Pirkei Avot",
          "Melekhet Shelomoh on Mishnah Arakhin",
          "Melekhet Shelomoh on Mishnah Avodah Zarah",
          "Melekhet Shelomoh on Mishnah Bava Batra",
          "Melekhet Shelomoh on Mishnah Bava Kamma",
          "Melekhet Shelomoh on Mishnah Bava Metzia",
          "Melekhet Shelomoh on Mishnah Beitzah",
          "Melekhet Shelomoh on Mishnah Bekhorot",
          "Melekhet Shelomoh on Mishnah Berakhot",
          "Melekhet Shelomoh on Mishnah Bikkurim",
          "Melekhet Shelomoh on Mishnah Chagigah",
          "Melekhet Shelomoh on Mishnah Challah",
          "Melekhet Shelomoh on Mishnah Chullin",
          "Melekhet Shelomoh on Mishnah Demai",
          "Melekhet Shelomoh on Mishnah Eduyot",
          "Melekhet Shelomoh on Mishnah Eruvin",
          "Melekhet Shelomoh on Mishnah Gittin",
          "Melekhet Shelomoh on Mishnah Horayot",
          "Melekhet Shelomoh on Mishnah Kelim",
          "Melekhet Shelomoh on Mishnah Keritot",
          "Melekhet Shelomoh on Mishnah Ketubot",
          "Melekhet Shelomoh on Mishnah Kiddushin",
          "Melekhet Shelomoh on Mishnah Kilayim",
          "Melekhet Shelomoh on Mishnah Kinnim",
          "Melekhet Shelomoh on Mishnah Maaser Sheni",
          "Melekhet Shelomoh on Mishnah Maasrot",
          "Melekhet Shelomoh on Mishnah Makhshirin",
          "Melekhet Shelomoh on Mishnah Makkot",
          "Melekhet Shelomoh on Mishnah Megillah",
          "Melekhet Shelomoh on Mishnah Meilah",
          "Melekhet Shelomoh on Mishnah Menachot",
          "Melekhet Shelomoh on Mishnah Middot",
          "Melekhet Shelomoh on Mishnah Mikvaot",
          "Melekhet Shelomoh on Mishnah Moed Katan",
          "Melekhet Shelomoh on Mishnah Nazir",
          "Melekhet Shelomoh on Mishnah Nedarim",
          "Melekhet Shelomoh on Mishnah Negaim",
          "Melekhet Shelomoh on Mishnah Niddah",
          "Melekhet Shelomoh on Mishnah Oholot",
          "Melekhet Shelomoh on Mishnah Oktzin",
          "Melekhet Shelomoh on Mishnah Orlah",
          "Melekhet Shelomoh on Mishnah Parah",
          "Melekhet Shelomoh on Mishnah Peah",
          "Melekhet Shelomoh on Mishnah Pesachim",
          "Melekhet Shelomoh on Mishnah Rosh Hashanah",
          "Melekhet Shelomoh on Mishnah Sanhedrin",
          "Melekhet Shelomoh on Mishnah Shabbat",
          "Melekhet Shelomoh on Mishnah Shekalim",
          "Melekhet Shelomoh on Mishnah Sheviit",
          "Melekhet Shelomoh on Mishnah Shevuot",
          "Melekhet Shelomoh on Mishnah Sotah",
          "Melekhet Shelomoh on Mishnah Sukkah",
          "Melekhet Shelomoh on Mishnah Tahorot",
          "Melekhet Shelomoh on Mishnah Tamid",
          "Melekhet Shelomoh on Mishnah Temurah",
          "Melekhet Shelomoh on Mishnah Terumot",
          "Melekhet Shelomoh on Mishnah Tevul Yom",
          "Melekhet Shelomoh on Mishnah Yadayim",
          "Melekhet Shelomoh on Mishnah Yevamot",
          "Melekhet Shelomoh on Mishnah Yoma",
          "Melekhet Shelomoh on Mishnah Zavim",
          "Melekhet Shelomoh on Mishnah Zevachim",
          "Petach Einayim on Mishnah Bikkurim",
          "Petach Einayim on Mishnah Challah",
          "Petach Einayim on Mishnah Demai",
          "Petach Einayim on Mishnah Eduyot",
          "Petach Einayim on Mishnah Kelim",
          "Petach Einayim on Mishnah Kilayim",
          "Petach Einayim on Mishnah Kinnim",
          "Petach Einayim on Mishnah Maaser Sheni",
          "Petach Einayim on Mishnah Maasrot",
          "Petach Einayim on Mishnah Makhshirin",
          "Petach Einayim on Mishnah Middot",
          "Petach Einayim on Mishnah Mikvaot",
          "Petach Einayim on Mishnah Negaim",
          "Petach Einayim on Mishnah Oholot",
          "Petach Einayim on Mishnah Orlah",
          "Petach Einayim on Mishnah Parah",
          "Petach Einayim on Mishnah Peah",
          "Petach Einayim on Mishnah Shekalim",
          "Petach Einayim on Mishnah Sheviit",
          "Petach Einayim on Mishnah Tahorot",
          "Petach Einayim on Mishnah Terumot",
          "Petach Einayim on Mishnah Tevul Yom",
          "Petach Einayim on Mishnah Yadayim",
          "Petach Einayim on Mishnah Zavim",
          "R' Shemaiah on Mishnah Middot",
          "Rambam on Mishnah Arakhin",
          "Rambam on Mishnah Beitzah",
          "Rambam on Mishnah Bikkurim",
          "Rambam on Mishnah Chagigah",
          "Rambam on Mishnah Demai",
          "Rambam on Mishnah Gittin",
          "Rambam on Mishnah Kelim",
          "Rambam on Mishnah Keritot",
          "Rambam on Mishnah Kilayim",
          "Rambam on Mishnah Kinnim",
          "Rambam on Mishnah Maaser Sheni",
          "Rambam on Mishnah Maasrot",
          "Rambam on Mishnah Makhshirin",
          "Rambam on Mishnah Megillah",
          "Rambam on Mishnah Meilah",
          "Rambam on Mishnah Menachot",
          "Rambam on Mishnah Middot",
          "Rambam on Mishnah Mikvaot",
          "Rambam on Mishnah Moed Katan",
          "Rambam on Mishnah Nazir",
          "Rambam on Mishnah Nedarim",
          "Rambam on Mishnah Negaim",
          "Rambam on Mishnah Oholot",
          "Rambam on Mishnah Oktzin",
          "Rambam on Mishnah Orlah",
          "Rambam on Mishnah Parah",
          "Rambam on Mishnah Peah",
          "Rambam on Mishnah Pesachim",
          "Rambam on Mishnah Rosh Hashanah",
          "Rambam on Mishnah Shabbat",
          "Rambam on Mishnah Shekalim",
          "Rambam on Mishnah Sheviit",
          "Rambam on Mishnah Shevuot",
          "Rambam on Mishnah Sotah",
          "Rambam on Mishnah Sukkah",
          "Rambam on Mishnah Tahorot",
          "Rambam on Mishnah Tamid",
          "Rambam on Mishnah Temurah",
          "Rambam on Mishnah Tevul Yom",
          "Rambam on Mishnah Yoma",
          "Rambam on Mishnah Zavim",
          "Rash MiShantz on Mishnah Bikkurim",
          "Rash MiShantz on Mishnah Challah",
          "Rash MiShantz on Mishnah Demai",
          "Rash MiShantz on Mishnah Kelim",
          "Rash MiShantz on Mishnah Kilayim",
          "Rash MiShantz on Mishnah Maaser Sheni",
          "Rash MiShantz on Mishnah Maasrot",
          "Rash MiShantz on Mishnah Makhshirin",
          "Rash MiShantz on Mishnah Mikvaot",
          "Rash MiShantz on Mishnah Negaim",
          "Rash MiShantz on Mishnah Oktzin",
          "Rash MiShantz on Mishnah Orlah",
          "Rash MiShantz on Mishnah Parah",
          "Rash MiShantz on Mishnah Peah",
          "Rash MiShantz on Mishnah Sheviit",
          "Rash MiShantz on Mishnah Tahorot",
          "Rash MiShantz on Mishnah Terumot",
          "Rash MiShantz on Mishnah Tevul Yom",
          "Rash MiShantz on Mishnah Yadayim",
          "Rash MiShantz on Mishnah Zavim",
          "Rashash on Mishnah Arakhin",
          "Rashash on Mishnah Avodah Zarah",
          "Rashash on Mishnah Bava Batra",
          "Rashash on Mishnah Bava Kamma",
          "Rashash on Mishnah Bava Metzia",
          "Rashash on Mishnah Beitzah",
          "Rashash on Mishnah Bekhorot",
          "Rashash on Mishnah Berakhot",
          "Rashash on Mishnah Bikkurim",
          "Rashash on Mishnah Chagigah",
          "Rashash on Mishnah Challah",
          "Rashash on Mishnah Chullin",
          "Rashash on Mishnah Demai",
          "Rashash on Mishnah Eduyot",
          "Rashash on Mishnah Eruvin",
          "Rashash on Mishnah Gittin",
          "Rashash on Mishnah Horayot",
          "Rashash on Mishnah Kelim",
          "Rashash on Mishnah Keritot",
          "Rashash on Mishnah Ketubot",
          "Rashash on Mishnah Kiddushin",
          "Rashash on Mishnah Kilayim",
          "Rashash on Mishnah Kinnim",
          "Rashash on Mishnah Maaser Sheni",
          "Rashash on Mishnah Maasrot",
          "Rashash on Mishnah Makhshirin",
          "Rashash on Mishnah Makkot",
          "Rashash on Mishnah Megillah",
          "Rashash on Mishnah Meilah",
          "Rashash on Mishnah Menachot",
          "Rashash on Mishnah Middot",
          "Rashash on Mishnah Mikvaot",
          "Rashash on Mishnah Moed Katan",
          "Rashash on Mishnah Nazir",
          "Rashash on Mishnah Nedarim",
          "Rashash on Mishnah Negaim",
          "Rashash on Mishnah Niddah",
          "Rashash on Mishnah Oholot",
          "Rashash on Mishnah Oktzin",
          "Rashash on Mishnah Orlah",
          "Rashash on Mishnah Parah",
          "Rashash on Mishnah Peah",
          "Rashash on Mishnah Pesachim",
          "Rashash on Mishnah Rosh Hashanah",
          "Rashash on Mishnah Sanhedrin",
          "Rashash on Mishnah Shabbat",
          "Rashash on Mishnah Shekalim",
          "Rashash on Mishnah Sheviit",
          "Rashash on Mishnah Shevuot",
          "Rashash on Mishnah Sotah",
          "Rashash on Mishnah Sukkah",
          "Rashash on Mishnah Tahorot",
          "Rashash on Mishnah Tamid",
          "Rashash on Mishnah Temurah",
          "Rashash on Mishnah Terumot",
          "Rashash on Mishnah Tevul Yom",
          "Rashash on Mishnah Yadayim",
          "Rashash on Mishnah Yevamot",
          "Rashash on Mishnah Yoma",
          "Rashash on Mishnah Zavim",
          "Rashash on Mishnah Zevachim",
          "Rashash on Pirkei Avot",
          "Tosafot Yom Tov on Mishnah Arakhin",
          "Tosafot Yom Tov on Mishnah Avodah Zarah",
          "Tosafot Yom Tov on Mishnah Bava Batra",
          "Tosafot Yom Tov on Mishnah Bava Kamma",
          "Tosafot Yom Tov on Mishnah Bava Metzia",
          "Tosafot Yom Tov on Mishnah Beitzah",
          "Tosafot Yom Tov on Mishnah Bekhorot",
          "Tosafot Yom Tov on Mishnah Berakhot",
          "Tosafot Yom Tov on Mishnah Bikkurim",
          "Tosafot Yom Tov on Mishnah Chagigah",
          "Tosafot Yom Tov on Mishnah Challah",
          "Tosafot Yom Tov on Mishnah Chullin",
          "Tosafot Yom Tov on Mishnah Demai",
          "Tosafot Yom Tov on Mishnah Eduyot",
          "Tosafot Yom Tov on Mishnah Eruvin",
          "Tosafot Yom Tov on Mishnah Gittin",
          "Tosafot Yom Tov on Mishnah Horayot",
          "Tosafot Yom Tov on Mishnah Kelim",
          "Tosafot Yom Tov on Mishnah Keritot",
          "Tosafot Yom Tov on Mishnah Ketubot",
          "Tosafot Yom Tov on Mishnah Kiddushin",
          "Tosafot Yom Tov on Mishnah Kilayim",
          "Tosafot Yom Tov on Mishnah Kinnim",
          "Tosafot Yom Tov on Mishnah Maaser Sheni",
          "Tosafot Yom Tov on Mishnah Maasrot",
          "Tosafot Yom Tov on Mishnah Makhshirin",
          "Tosafot Yom Tov on Mishnah Makkot",
          "Tosafot Yom Tov on Mishnah Megillah",
          "Tosafot Yom Tov on Mishnah Meilah",
          "Tosafot Yom Tov on Mishnah Menachot",
          "Tosafot Yom Tov on Mishnah Middot",
          "Tosafot Yom Tov on Mishnah Mikvaot",
          "Tosafot Yom Tov on Mishnah Moed Katan",
          "Tosafot Yom Tov on Mishnah Nazir",
          "Tosafot Yom Tov on Mishnah Nedarim",
          "Tosafot Yom Tov on Mishnah Niddah",
          "Tosafot Yom Tov on Mishnah Oktzin",
          "Tosafot Yom Tov on Mishnah Orlah",
          "Tosafot Yom Tov on Mishnah Parah",
          "Tosafot Yom Tov on Mishnah Rosh Hashanah",
          "Tosafot Yom Tov on Mishnah Sanhedrin",
          "Tosafot Yom Tov on Mishnah Shabbat",
          "Tosafot Yom Tov on Mishnah Shekalim",
          "Tosafot Yom Tov on Mishnah Sheviit",
          "Tosafot Yom Tov on Mishnah Shevuot",
          "Tosafot Yom Tov on Mishnah Sotah",
          "Tosafot Yom Tov on Mishnah Sukkah",
          "Tosafot Yom Tov on Mishnah Tahorot",
          "Tosafot Yom Tov on Mishnah Tamid",
          "Tosafot Yom Tov on Mishnah Temurah",
          "Tosafot Yom Tov on Mishnah Terumot",
          "Tosafot Yom Tov on Mishnah Tevul Yom",
          "Tosafot Yom Tov on Mishnah Yadayim",
          "Tosafot Yom Tov on Mishnah Yevamot",
          "Tosafot Yom Tov on Mishnah Yoma",
          "Tosafot Yom Tov on Mishnah Zavim",
          "Tosafot Yom Tov on Mishnah Zevachim",
          "Tosefot Yom Tov on Mishnah Peah",
          "Yachin on Mishnah Arakhin",
          "Yachin on Mishnah Avodah Zarah",
          "Yachin on Mishnah Bava Kamma",
          "Yachin on Mishnah Bava Metzia",
          "Yachin on Mishnah Beitzah",
          "Yachin on Mishnah Bekhorot",
          "Yachin on Mishnah Berakhot",
          "Yachin on Mishnah Bikkurim",
          "Yachin on Mishnah Chagigah",
          "Yachin on Mishnah Chullin",
          "Yachin on Mishnah Demai",
          "Yachin on Mishnah Eduyot",
          "Yachin on Mishnah Eruvin",
          "Yachin on Mishnah Gittin",
          "Yachin on Mishnah Horayot",
          "Yachin on Mishnah Kelim",
          "Yachin on Mishnah Keritot",
          "Yachin on Mishnah Ketubot",
          "Yachin on Mishnah Kiddushin",
          "Yachin on Mishnah Kilayim",
          "Yachin on Mishnah Kinnim",
          "Yachin on Mishnah Maaser Sheni",
          "Yachin on Mishnah Makhshirin",
          "Yachin on Mishnah Makkot",
          "Yachin on Mishnah Megillah",
          "Yachin on Mishnah Meilah",
          "Yachin on Mishnah Menachot",
          "Yachin on Mishnah Middot",
          "Yachin on Mishnah Mikvaot",
          "Yachin on Mishnah Moed Katan",
          "Yachin on Mishnah Nazir",
          "Yachin on Mishnah Nedarim",
          "Yachin on Mishnah Negaim",
          "Yachin on Mishnah Niddah",
          "Yachin on Mishnah Oholot",
          "Yachin on Mishnah Oktzin",
          "Yachin on Mishnah Orlah",
          "Yachin on Mishnah Parah",
          "Yachin on Mishnah Peah",
          "Yachin on Mishnah Rosh Hashanah",
          "Yachin on Mishnah Sanhedrin",
          "Yachin on Mishnah Shabbat",
          "Yachin on Mishnah Shekalim",
          "Yachin on Mishnah Sheviit",
          "Yachin on Mishnah Shevuot",
          "Yachin on Mishnah Sotah",
          "Yachin on Mishnah Sukkah",
          "Yachin on Mishnah Tahorot",
          "Yachin on Mishnah Temurah",
          "Yachin on Mishnah Terumot",
          "Yachin on Mishnah Tevul Yom",
          "Yachin on Mishnah Yevamot",
          "Yachin on Mishnah Yoma",
          "Yachin on Mishnah Zavim",
          "Yachin on Mishnah Zevachim"
        ],
        "startedCommentaries": [
          "Bartenura on Mishnah Avodah Zarah",
          "Bartenura on Mishnah Bava Batra",
          "Bartenura on Mishnah Bava Kamma",
          "Bartenura on Mishnah Bava Metzia",
          "Bartenura on Mishnah Beitzah",
          "Bartenura on Mishnah Berakhot",
          "Bartenura on Mishnah Bikkurim",
          "Bartenura on Mishnah Chagigah",
          "Bartenura on Mishnah Challah",
          "Bartenura on Mishnah Eduyot",
          "Bartenura on Mishnah Eruvin",
          "Bartenura on Mishnah Horayot",
          "Bartenura on Mishnah Keritot",
          "Bartenura on Mishnah Kiddushin",
          "Bartenura on Mishnah Kinnim",
          "Bartenura on Mishnah Maaser Sheni",
          "Bartenura on Mishnah Maasrot",
          "Bartenura on Mishnah Makkot",
          "Bartenura on Mishnah Megillah",
          "Bartenura on Mishnah Meilah",
          "Bartenura on Mishnah Middot",
          "Bartenura on Mishnah Moed Katan",
          "Bartenura on Mishnah Nedarim",
          "Bartenura on Mishnah Orlah",
          "Bartenura on Mishnah Peah",
          "Bartenura on Mishnah Pesachim",
          "Bartenura on Mishnah Rosh Hashanah",
          "Bartenura on Mishnah Shabbat",
          "Bartenura on Mishnah Shekalim",
          "Bartenura on Mishnah Shevuot",
          "Bartenura on Mishnah Sotah",
          "Bartenura on Mishnah Sukkah",
          "Bartenura on Mishnah Tamid",
          "Bartenura on Mishnah Terumot",
          "Bartenura on Mishnah Yoma",
          "Bartenura on Pirkei Avot",
          "Boaz on Pirkei Avot",
          "Ikar Tosafot Yom Tov on Mishnah Berakhot",
          "Ikar Tosafot Yom Tov on Mishnah Nazir",
          "Ikar Tosafot Yom Tov on Mishnah Rosh Hashanah",
          "Ikar Tosafot Yom Tov on Mishnah Sanhedrin",
          "Ikar Tosafot Yom Tov on Mishnah Sotah",
          "Ikar Tosafot Yom Tov on Mishnah Yoma",
          "Ikar Tosafot Yom Tov on Pirkei Avot",
          "Rabbeinu Yonah on Pirkei Avot",
          "Rambam on Mishnah Avodah Zarah",
          "Rambam on Mishnah Bava Batra",
          "Rambam on Mishnah Bava Kamma",
          "Rambam on Mishnah Bava Metzia",
          "Rambam on Mishnah Bekhorot",
          "Rambam on Mishnah Berakhot",
          "Rambam on Mishnah Challah",
          "Rambam on Mishnah Chullin",
          "Rambam on Mishnah Eduyot",
          "Rambam on Mishnah Eruvin",
          "Rambam on Mishnah Horayot",
          "Rambam on Mishnah Ketubot",
          "Rambam on Mishnah Kiddushin",
          "Rambam on Mishnah Makkot",
          "Rambam on Mishnah Niddah",
          "Rambam on Mishnah Sanhedrin",
          "Rambam on Mishnah Terumot",
          "Rambam on Mishnah Yadayim",
          "Rambam on Mishnah Yevamot",
          "Rambam on Mishnah Zevachim",
          "Rambam on Pirkei Avot",
          "Rash MiShantz on Mishnah Oholot",
          "Tosafot Yom Tov on Mishnah Negaim",
          "Tosafot Yom Tov on Mishnah Oholot",
          "Tosafot Yom Tov on Mishnah Pesachim",
          "Tosafot Yom Tov on Pirkei Avot",
          "Yachin on Mishnah Bava Batra",
          "Yachin on Mishnah Challah",
          "Yachin on Mishnah Maasrot",
          "Yachin on Mishnah Pesachim",
          "Yachin on Mishnah Tamid",
          "Yachin on Mishnah Yadayim",
          "Yachin on Pirkei Avot"
        ]
      },
      "Talmud Bavli": {
        "texts": [
          "Arakhin",
          "Avodah Zarah",
          "Bava Batra",
          "Bava Kamma",
          "Bava Metzia",
          "Beitzah",
          "Bekhorot",
          "Berakhot",
          "Chagigah",
          "Chidushei Halachot on Yevamot; Alternate Version",
          "Chullin",
          "Eruvin",
          "Gittin",
          "Horayot",
          "Keritot",
          "Ketubot",
          "Kiddushin",
          "Makkot",
          "Megillah",
          "Meilah",
          "Menachot",
          "Mitzpeh Etan on Avot D'Rabbi Natan",
          "Moed Katan",
          "Nazir",
          "Nedarim",
          "Niddah",
          "Pesachim",
          "Rif Bava Kamma",
          "Rif Bava Metzia",
          "Rif Beitzah",
          "Rif Chullin",
          "Rif Eruvin",
          "Rif Gittin",
          "Rif Halakhot Ketanot (Menachot)",
          "Rif Ketubot",
          "Rif Makkot",
          "Rif Moed Katan",
          "Rif Nedarim",
          "Rif Sanhedrin",
          "Rif Shabbat",
          "Rif Shevuot",
          "Rif Sukkah",
          "Rif Ta'anit",
          "Rif Yevamot",
          "Rif Yoma",
          "Rishon Letzion on Avot D'Rabbi Natan",
          "Rosh Hashanah",
          "Sanhedrin",
          "Shabbat",
          "Shevuot",
          "Sotah",
          "Sukkah",
          "Taanit",
          "Tamid",
          "Temurah",
          "Tumat Yesharim on Avot D'Rabbi Natan",
          "Yevamot",
          "Yoma",
          "Zevachim"
        ],
        "startedTexts": [
          "Binyan Yehoshua on Avot D'Rabbi Natan",
          "Gra's Nuschah on Avot D'Rabbi Natan",
          "Haggahot R' Yeshaya Berlin on Avot D'Rabbi Natan",
          "Haggahot Ya'avetz on Avot D'Rabbi Natan",
          "Kisse Rahamim on Avot D'Rabbi Natan",
          "Rif Avodah Zarah",
          "Rif Bava Batra",
          "Rif Berakhot",
          "Rif Kiddushin",
          "Rif Megillah",
          "Rif Pesachim",
          "Rif Rosh Hashanah"
        ],
        "commentaries": [
          "Beur Reuven on Bava Kamma",
          "Chidushei Agadot on Arakhin",
          "Chidushei Agadot on Bava Kamma",
          "Chidushei Agadot on Beitzah",
          "Chidushei Agadot on Horayot",
          "Chidushei Agadot on Keritot",
          "Chidushei Agadot on Ketubot",
          "Chidushei Agadot on Meilah",
          "Chidushei Agadot on Moed Katan",
          "Chidushei Agadot on Nazir",
          "Chidushei Agadot on Niddah",
          "Chidushei Agadot on Pesachim",
          "Chidushei Agadot on Shevuot",
          "Chidushei Agadot on Sukkah",
          "Chidushei Agadot on Tamid",
          "Chidushei Agadot on Temurah",
          "Chidushei Agadot on Yevamot",
          "Chidushei Agadot on Zevachim",
          "Chidushei Halachot on Bava Batra",
          "Chidushei Halachot on Bava Kamma",
          "Chidushei Halachot on Beitzah",
          "Chidushei Halachot on Bekhorot",
          "Chidushei Halachot on Berakhot",
          "Chidushei Halachot on Chagigah",
          "Chidushei Halachot on Chullin",
          "Chidushei Halachot on Eruvin",
          "Chidushei Halachot on Gittin",
          "Chidushei Halachot on Horayot",
          "Chidushei Halachot on Kiddushin",
          "Chidushei Halachot on Makkot",
          "Chidushei Halachot on Megillah",
          "Chidushei Halachot on Menachot",
          "Chidushei Halachot on Moed Katan",
          "Chidushei Halachot on Nedarim",
          "Chidushei Halachot on Niddah",
          "Chidushei Halachot on Pesachim",
          "Chidushei Halachot on Rosh Hashanah",
          "Chidushei Halachot on Sanhedrin",
          "Chidushei Halachot on Shabbat",
          "Chidushei Halachot on Shevuot",
          "Chidushei Halachot on Sotah",
          "Chidushei Halachot on Sukkah",
          "Chidushei Halachot on Taanit",
          "Chidushei Halachot on Yevamot",
          "Chidushei Halachot on Yoma",
          "Chokhmat Shlomo on Bava Batra",
          "Chokhmat Shlomo on Bava Kamma",
          "Chokhmat Shlomo on Bava Metzia",
          "Chokhmat Shlomo on Beitzah",
          "Chokhmat Shlomo on Berakhot",
          "Chokhmat Shlomo on Chullin",
          "Chokhmat Shlomo on Eruvin",
          "Chokhmat Shlomo on Gittin",
          "Chokhmat Shlomo on Ketubot",
          "Chokhmat Shlomo on Kiddushin",
          "Chokhmat Shlomo on Makkot",
          "Chokhmat Shlomo on Niddah",
          "Chokhmat Shlomo on Pesachim",
          "Chokhmat Shlomo on Sanhedrin",
          "Chokhmat Shlomo on Shabbat",
          "Chokhmat Shlomo on Shevuot",
          "Chokhmat Shlomo on Sotah",
          "Chokhmat Shlomo on Sukkah",
          "Chokhmat Shlomo on Yevamot",
          "Commentary of Chida on Tractate Gerim",
          "Divrey Chamudot on Berakhot",
          "Divrey Chamudot on Menachot",
          "Divrey Chamudot on Niddah",
          "Gilyon HaShas on Arakhin",
          "Gilyon HaShas on Avodah Zarah",
          "Gilyon HaShas on Bava Batra",
          "Gilyon HaShas on Bava Kamma",
          "Gilyon HaShas on Bava Metzia",
          "Gilyon HaShas on Beitzah",
          "Gilyon HaShas on Bekhorot",
          "Gilyon HaShas on Berakhot",
          "Gilyon HaShas on Chagigah",
          "Gilyon HaShas on Chullin",
          "Gilyon HaShas on Eruvin",
          "Gilyon HaShas on Gittin",
          "Gilyon HaShas on Horayot",
          "Gilyon HaShas on Keritot",
          "Gilyon HaShas on Ketubot",
          "Gilyon HaShas on Kiddushin",
          "Gilyon HaShas on Makkot",
          "Gilyon HaShas on Megillah",
          "Gilyon HaShas on Meilah",
          "Gilyon HaShas on Menachot",
          "Gilyon HaShas on Moed Katan",
          "Gilyon HaShas on Nazir",
          "Gilyon HaShas on Nedarim",
          "Gilyon HaShas on Niddah",
          "Gilyon HaShas on Pesachim",
          "Gilyon HaShas on Rosh Hashanah",
          "Gilyon HaShas on Sanhedrin",
          "Gilyon HaShas on Shabbat",
          "Gilyon HaShas on Shevuot",
          "Gilyon HaShas on Sotah",
          "Gilyon HaShas on Sukkah",
          "Gilyon HaShas on Taanit",
          "Gilyon HaShas on Temurah",
          "Gilyon HaShas on Yevamot",
          "Gilyon HaShas on Yoma",
          "Gilyon HaShas on Zevachim",
          "Gra's Nuschah on Tractate Kallah",
          "Gra's Nuschah on Tractate Semachot",
          "Gra's Nuschah on Tractate Soferim",
          "Haggahot and Marei Mekomot on Tractate Kallah Rabbati",
          "Haggahot on Tractate Avadim",
          "Haggahot on Tractate Kutim",
          "Haggahot on Tractate Mezuzah",
          "Haggahot on Tractate Tefillin",
          "Haggahot on Tractate Tzitzit",
          "Haggahot R' Yeshaya Berlin on Tractate Derekh Eretz Rabbah",
          "Haggahot R' Yeshaya Berlin on Tractate Derekh Eretz Zuta",
          "Haggahot R' Yeshaya Berlin on Tractate Gerim",
          "Haggahot R' Yeshaya Berlin on Tractate Kallah",
          "Haggahot R' Yeshaya Berlin on Tractate Semachot",
          "Haggahot R' Yeshaya Berlin on Tractate Soferim",
          "Haggahot Ya'avetz on Tractate Semachot",
          "Haggahot Ya'avetz on Tractate Soferim",
          "Kisse Rahamim on Tractate Kallah",
          "Korban Netanel on Beitzah",
          "Korban Netanel on Eruvin",
          "Korban Netanel on Gittin",
          "Korban Netanel on Ketubot",
          "Korban Netanel on Kiddushin",
          "Korban Netanel on Megillah",
          "Korban Netanel on Nedarim",
          "Korban Netanel on Pesachim",
          "Korban Netanel on Rosh Hashanah",
          "Korban Netanel on Sukkah",
          "Korban Netanel on Taanit",
          "Korban Netanel on Yevamot",
          "Korban Netanel on Yoma",
          "Maharam on Bava Batra",
          "Maharam on Bava Kamma",
          "Maharam on Bava Metzia",
          "Maharam on Beitzah",
          "Maharam on Chullin",
          "Maharam on Eruvin",
          "Maharam on Gittin",
          "Maharam on Ketubot",
          "Maharam on Kiddushin",
          "Maharam on Makkot",
          "Maharam on Niddah",
          "Maharam on Pesachim",
          "Maharam on Sanhedrin",
          "Maharam on Shabbat",
          "Maharam on Sukkah",
          "Maharam on Yevamot",
          "Maharam Schiff on Bava Batra",
          "Maharam Schiff on Bava Kamma",
          "Maharam Schiff on Beitzah",
          "Maharam Schiff on Eruvin",
          "Maharam Schiff on Gittin",
          "Maharam Schiff on Ketubot",
          "Maharam Schiff on Rosh Hashanah",
          "Maharam Schiff on Sanhedrin",
          "Maharam Schiff on Shabbat",
          "Maharam Schiff on Zevachim",
          "Mesorat HaShas on Tractate Avadim",
          "Mesorat HaShas on Tractate Kutim",
          "Mesorat HaShas on Tractate Mezuzah",
          "Mesorat HaShas on Tractate Sefer Torah",
          "Mesorat HaShas on Tractate Tefillin",
          "Mesorat HaShas on Tractate Tzitzit",
          "Nachalat Ya'akov on Tractate Gerim",
          "Nachalat Ya'akov on Tractate Kallah",
          "Nachalat Ya'akov on Tractate Semachot",
          "New Nuschah on Tractate Gerim",
          "Nuschaot from Manuscripts on Tractate Soferim",
          "Penei Yehoshua on Beitzah",
          "Penei Yehoshua on Berakhot",
          "Penei Yehoshua on Chullin",
          "Penei Yehoshua on Gittin",
          "Penei Yehoshua on Ketubot",
          "Penei Yehoshua on Makkot",
          "Penei Yehoshua on Megillah",
          "Penei Yehoshua on Pesachim",
          "Penei Yehoshua on Rosh Hashanah",
          "Penei Yehoshua on Shevuot",
          "Penei Yehoshua on Sukkah",
          "Penei Yehoshua on Yoma",
          "Petach Einayim on Arakhin",
          "Petach Einayim on Bava Batra",
          "Petach Einayim on Bava Kamma",
          "Petach Einayim on Bava Metzia",
          "Petach Einayim on Beitzah",
          "Petach Einayim on Bekhorot",
          "Petach Einayim on Chagigah",
          "Petach Einayim on Chullin",
          "Petach Einayim on Eruvin",
          "Petach Einayim on Gittin",
          "Petach Einayim on Horayot",
          "Petach Einayim on Keritot",
          "Petach Einayim on Ketubot",
          "Petach Einayim on Kiddushin",
          "Petach Einayim on Makkot",
          "Petach Einayim on Megillah",
          "Petach Einayim on Meilah",
          "Petach Einayim on Menachot",
          "Petach Einayim on Moed Katan",
          "Petach Einayim on Nazir",
          "Petach Einayim on Nedarim",
          "Petach Einayim on Niddah",
          "Petach Einayim on Pesachim",
          "Petach Einayim on Rosh Hashanah",
          "Petach Einayim on Shabbat",
          "Petach Einayim on Shevuot",
          "Petach Einayim on Sotah",
          "Petach Einayim on Sukkah",
          "Petach Einayim on Taanit",
          "Petach Einayim on Tamid",
          "Petach Einayim on Temurah",
          "Petach Einayim on Yevamot",
          "Petach Einayim on Yoma",
          "Petach Einayim on Zevachim",
          "Pilpula Charifta on Avodah Zarah",
          "Pilpula Charifta on Bava Batra",
          "Pilpula Charifta on Makkot",
          "Pilpula Charifta on Sanhedrin",
          "Pilpula Charifta on Shevuot",
          "Rabbeinu Chananel on Bava Kamma",
          "Rabbeinu Chananel on Bava Metzia",
          "Rabbeinu Chananel on Eruvin",
          "Rabbeinu Chananel on Makkot",
          "Rabbeinu Chananel on Megillah",
          "Rabbeinu Chananel on Moed Katan",
          "Rabbeinu Chananel on Rosh Hashanah",
          "Rabbeinu Chananel on Sanhedrin",
          "Rabbeinu Chananel on Shevuot",
          "Rabbeinu Chananel on Sukkah",
          "Rabbeinu Chananel on Yoma",
          "Rashash on Arakhin",
          "Rashash on Avodah Zarah",
          "Rashash on Bava Batra",
          "Rashash on Bava Kamma",
          "Rashash on Bava Metzia",
          "Rashash on Beitzah",
          "Rashash on Bekhorot",
          "Rashash on Berakhot",
          "Rashash on Chagigah",
          "Rashash on Chullin",
          "Rashash on Eruvin",
          "Rashash on Gittin",
          "Rashash on Horayot",
          "Rashash on Keritot",
          "Rashash on Ketubot",
          "Rashash on Kiddushin",
          "Rashash on Makkot",
          "Rashash on Megillah",
          "Rashash on Meilah",
          "Rashash on Menachot",
          "Rashash on Moed Katan",
          "Rashash on Nazir",
          "Rashash on Nedarim",
          "Rashash on Niddah",
          "Rashash on Pesachim",
          "Rashash on Rosh Hashanah",
          "Rashash on Sanhedrin",
          "Rashash on Shabbat",
          "Rashash on Shevuot",
          "Rashash on Sotah",
          "Rashash on Sukkah",
          "Rashash on Taanit",
          "Rashash on Temurah",
          "Rashash on Yevamot",
          "Rashash on Yoma",
          "Rashash on Zevachim",
          "Rashba on Bava Batra",
          "Rashba on Bava Kamma",
          "Rashba on Beitzah",
          "Rashba on Chullin",
          "Rashba on Eruvin",
          "Rashba on Gittin",
          "Rashba on Ketubot",
          "Rashba on Kiddushin",
          "Rashba on Megillah",
          "Rashba on Menachot",
          "Rashba on Nedarim",
          "Rashba on Rosh Hashanah",
          "Rashba on Shabbat",
          "Rashba on Shevuot",
          "Rashba on Yevamot",
          "Rashbam on Menachot",
          "Rashi on Meilah",
          "Rashi on Moed Katan",
          "Rashi on Temurah",
          "Rav Nissim Gaon on Berakhot",
          "Rav Nissim Gaon on Shabbat",
          "Rishon Letzion on Tractate Soferim",
          "Ritva on Chullin",
          "Ritva on Eruvin",
          "Ritva on Ketubot",
          "Ritva on Makkot",
          "Ritva on Moed Katan",
          "Ritva on Niddah",
          "Ritva on Rosh Hashanah",
          "Ritva on Shevuot",
          "Ritva on Taanit",
          "Ritva on Yevamot",
          "Ritva on Yoma",
          "Rosh on Bava Batra",
          "Rosh on Beitzah",
          "Rosh on Bekhorot",
          "Rosh on Chullin",
          "Rosh on Eruvin",
          "Rosh on Gittin",
          "Rosh on Ketubot",
          "Rosh on Makkot",
          "Rosh on Megillah",
          "Rosh on Menachot",
          "Rosh on Moed Katan",
          "Rosh on Nedarim",
          "Rosh on Niddah",
          "Rosh on Rosh Hashanah",
          "Rosh on Shevuot",
          "Rosh on Sukkah",
          "Rosh on Taanit",
          "Rosh on Yevamot",
          "Rosh on Yoma",
          "Shita Mekubetzet on Beitzah",
          "Shita Mekubetzet on Sotah",
          "Tiferet Shmuel on Gittin",
          "Tiferet Shmuel on Kiddushin",
          "Tiferet Shmuel on Nedarim",
          "Tiferet Shmuel on Pesachim",
          "Tiferet Shmuel on Shevuot",
          "Tiferet Shmuel on Sukkah",
          "Tiferet Shmuel on Yevamot",
          "Tiferet Shmuel on Yoma",
          "Tosafot on Horayot",
          "Tosafot on Keritot",
          "Tosafot on Meilah",
          "Tosafot on Moed Katan",
          "Tosafot on Shevuot",
          "Tosafot on Temurah",
          "Tosafot on Yoma",
          "Yad Ramah on Sanhedrin"
        ],
        "startedCommentaries": [
          "Chidushei Agadot on Avodah Zarah",
          "Chidushei Agadot on Bava Batra",
          "Chidushei Agadot on Bekhorot",
          "Chidushei Agadot on Berakhot",
          "Chidushei Agadot on Chagigah",
          "Chidushei Agadot on Chullin",
          "Chidushei Agadot on Eruvin",
          "Chidushei Agadot on Gittin",
          "Chidushei Agadot on Kiddushin",
          "Chidushei Agadot on Megillah",
          "Chidushei Agadot on Menachot",
          "Chidushei Agadot on Nedarim",
          "Chidushei Agadot on Sanhedrin",
          "Chidushei Agadot on Shabbat",
          "Chidushei Agadot on Sotah",
          "Chidushei Agadot on Taanit",
          "Chidushei Agadot on Yoma",
          "Chidushei Halachot on Avodah Zarah",
          "Chidushei Halachot on Bava Metzia",
          "Chidushei Halachot on Ketubot",
          "Kisse Rahamim on Tractate Soferim",
          "Maharam on Avodah Zarah",
          "Maharam Schiff on Bava Metzia",
          "Maharam Schiff on Chullin",
          "Nachalat Ya'akov on Tractate Soferim",
          "Penei Yehoshua on Bava Kamma",
          "Penei Yehoshua on Bava Metzia",
          "Penei Yehoshua on Kiddushin",
          "Penei Yehoshua on Shabbat",
          "Petach Einayim on Avodah Zarah",
          "Petach Einayim on Berakhot",
          "Petach Einayim on Sanhedrin",
          "Rabbeinu Chananel on Avodah Zarah",
          "Rabbeinu Chananel on Beitzah",
          "Rabbeinu Chananel on Chagigah",
          "Rabbeinu Chananel on Horayot",
          "Rabbeinu Chananel on Pesachim",
          "Rabbeinu Chananel on Taanit",
          "Rabbeinu Yonah on Berakhot",
          "Rashba on Avodah Zarah",
          "Rashba on Bava Metzia",
          "Rashba on Berakhot",
          "Rashba on Niddah",
          "Rashbam on Bava Batra",
          "Rashbam on Pesachim",
          "Rashi on Arakhin",
          "Rashi on Avodah Zarah",
          "Rashi on Bava Batra",
          "Rashi on Bava Kamma",
          "Rashi on Bava Metzia",
          "Rashi on Beitzah",
          "Rashi on Bekhorot",
          "Rashi on Berakhot",
          "Rashi on Chagigah",
          "Rashi on Chullin",
          "Rashi on Eruvin",
          "Rashi on Gittin",
          "Rashi on Horayot",
          "Rashi on Keritot",
          "Rashi on Ketubot",
          "Rashi on Kiddushin",
          "Rashi on Makkot",
          "Rashi on Megillah",
          "Rashi on Menachot",
          "Rashi on Nazir",
          "Rashi on Nedarim",
          "Rashi on Niddah",
          "Rashi on Pesachim",
          "Rashi on Rosh Hashanah",
          "Rashi on Sanhedrin",
          "Rashi on Shabbat",
          "Rashi on Shevuot",
          "Rashi on Sotah",
          "Rashi on Sukkah",
          "Rashi on Taanit",
          "Rashi on Yevamot",
          "Rashi on Yoma",
          "Rashi on Zevachim",
          "Ritva on Avodah Zarah",
          "Ritva on Berakhot",
          "Ritva on Kiddushin",
          "Ritva on Megillah",
          "Ritva on Pesachim",
          "Rosh on Avodah Zarah",
          "Rosh on Bava Kamma",
          "Rosh on Bava Metzia",
          "Rosh on Berakhot",
          "Rosh on Kiddushin",
          "Rosh on Pesachim",
          "Rosh on Sanhedrin",
          "Rosh on Shabbat",
          "Tosafot on Arakhin",
          "Tosafot on Avodah Zarah",
          "Tosafot on Bava Batra",
          "Tosafot on Bava Kamma",
          "Tosafot on Bava Metzia",
          "Tosafot on Beitzah",
          "Tosafot on Bekhorot",
          "Tosafot on Berakhot",
          "Tosafot on Chagigah",
          "Tosafot on Chullin",
          "Tosafot on Eruvin",
          "Tosafot on Gittin",
          "Tosafot on Ketubot",
          "Tosafot on Kiddushin",
          "Tosafot on Makkot",
          "Tosafot on Megillah",
          "Tosafot on Menachot",
          "Tosafot on Nazir",
          "Tosafot on Nedarim",
          "Tosafot on Niddah",
          "Tosafot on Pesachim",
          "Tosafot on Rosh Hashanah",
          "Tosafot on Sanhedrin",
          "Tosafot on Sotah",
          "Tosafot on Sukkah",
          "Tosafot on Taanit",
          "Tosafot on Yevamot",
          "Tosafot on Zevachim"
        ]
      },
      "Talmud Yerushalmi": {
        "texts": [
          "Jerusalem Talmud Avodah Zarah",
          "Jerusalem Talmud Bava Batra",
          "Jerusalem Talmud Bava Kamma",
          "Jerusalem Talmud Bava Metzia",
          "Jerusalem Talmud Beitzah",
          "Jerusalem Talmud Berakhot",
          "Jerusalem Talmud Bikkurim",
          "Jerusalem Talmud Chagigah",
          "Jerusalem Talmud Challah",
          "Jerusalem Talmud Demai",
          "Jerusalem Talmud Eruvin",
          "Jerusalem Talmud Gittin",
          "Jerusalem Talmud Horayot",
          "Jerusalem Talmud Ketubot",
          "Jerusalem Talmud Kiddushin",
          "Jerusalem Talmud Kilayim",
          "Jerusalem Talmud Maaser Sheni",
          "Jerusalem Talmud Maasrot",
          "Jerusalem Talmud Makkot",
          "Jerusalem Talmud Megillah",
          "Jerusalem Talmud Moed Katan",
          "Jerusalem Talmud Nazir",
          "Jerusalem Talmud Nedarim",
          "Jerusalem Talmud Orlah",
          "Jerusalem Talmud Peah",
          "Jerusalem Talmud Pesachim",
          "Jerusalem Talmud Rosh Hashanah",
          "Jerusalem Talmud Sanhedrin",
          "Jerusalem Talmud Shabbat",
          "Jerusalem Talmud Shekalim",
          "Jerusalem Talmud Sheviit",
          "Jerusalem Talmud Shevuot",
          "Jerusalem Talmud Sotah",
          "Jerusalem Talmud Sukkah",
          "Jerusalem Talmud Taanit",
          "Jerusalem Talmud Terumot",
          "Jerusalem Talmud Yevamot",
          "Jerusalem Talmud Yoma"
        ],
        "startedTexts": [],
        "commentaries": [
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Avodah Zarah",
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Bava Batra",
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Bava Kamma",
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Beitzah",
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Berakhot",
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Bikkurim",
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Demai",
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Gittin",
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Horayot",
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Kiddushin",
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Kilayim",
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Maasrot",
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Makkot",
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Moed Katan",
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Nazir",
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Nedarim",
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Peah",
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Pesachim",
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Shabbat",
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Shekalim",
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Shevuot",
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Terumot",
          "Haggahot Rabbi Menachem di Lonzano on Jerusalem Talmud Yoma",
          "Haggahot RaDO on Jerusalem Talmud Berakhot",
          "Haggahot RaDO on Jerusalem Talmud Challah",
          "Haggahot RaDO on Jerusalem Talmud Kilayim",
          "Haggahot RaDO on Jerusalem Talmud Maasrot",
          "Haggahot RaDO on Jerusalem Talmud Peah",
          "Haggahot RaDO on Jerusalem Talmud Shekalim",
          "Haggahot RaDO on Jerusalem Talmud Terumot",
          "Haggahot YaFeM on Jerusalem Talmud Berakhot",
          "Haggahot YaFeM on Jerusalem Talmud Bikkurim",
          "Haggahot YaFeM on Jerusalem Talmud Challah",
          "Haggahot YaFeM on Jerusalem Talmud Demai",
          "Haggahot YaFeM on Jerusalem Talmud Kilayim",
          "Haggahot YaFeM on Jerusalem Talmud Maaser Sheni",
          "Haggahot YaFeM on Jerusalem Talmud Maasrot",
          "Haggahot YaFeM on Jerusalem Talmud Orlah",
          "Haggahot YaFeM on Jerusalem Talmud Peah",
          "Haggahot YaFeM on Jerusalem Talmud Shekalim",
          "Haggahot YaFeM on Jerusalem Talmud Terumot"
        ],
        "startedCommentaries": []
      },
      "Halacha": {
        "texts": [
          "Commentary of Mahari Kurkus and Radbaz on Mishneh Torah, Vessels of the Sanctuary and Those who Serve Therein",
          "Gevurat Anashim",
          "Gray Matter I",
          "Gray Matter II",
          "Kitzur Shulchan Arukh",
          "Maharam of Padua on Mishneh Torah, The Sanhedrin and the Penalties within their Jurisdiction",
          "Mishneh Torah, Circumcision",
          "Mishneh Torah, Divorce",
          "Mishneh Torah, Forbidden Foods",
          "Mishneh Torah, Forbidden Intercourse",
          "Mishneh Torah, Foundations of the Torah",
          "Mishneh Torah, Fringes",
          "Mishneh Torah, Marriage",
          "Mishneh Torah, Negative Mitzvot",
          "Mishneh Torah, Reading the Shema",
          "Mishneh Torah, Rest on the Tenth of Tishrei",
          "Mishneh Torah, Ritual Slaughter",
          "Mishneh Torah, Scroll of Esther and Hanukkah",
          "Mishneh Torah, Sheqel Dues",
          "Mishneh Torah, The Order of Prayer",
          "Peri Megadim on Orach Chayim",
          "Piskei Challah",
          "Sefer HaParnas",
          "Toafot Re'em"
        ],
        "startedTexts": [
          "Arukh HaShulchan",
          "Be'er Mayim Chaim on Chafetz Chaim",
          "Biur Halacha",
          "Issur V'Heter L'Rabbeinu Yerucham",
          "Issur VeHeter LeRashi",
          "Kitzur Sefer Haredim of Rabbi Elazar Azcari",
          "Kol Bo",
          "Maaseh Rav",
          "Mateh Efrayim",
          "Mishneh Torah, Admission into the Sanctuary",
          "Mishneh Torah, Agents and Partners",
          "Mishneh Torah, Appraisals and Devoted Property",
          "Mishneh Torah, Blessings",
          "Mishneh Torah, Borrowing and Deposit",
          "Mishneh Torah, Creditor and Debtor",
          "Mishneh Torah, Daily Offerings and Additional Offerings",
          "Mishneh Torah, Damages to Property",
          "Mishneh Torah, Defilement by a Corpse",
          "Mishneh Torah, Defilement by Leprosy",
          "Mishneh Torah, Defilement of Foods",
          "Mishneh Torah, Diverse Species",
          "Mishneh Torah, Eruvin",
          "Mishneh Torah, Fasts",
          "Mishneh Torah, Festival Offering",
          "Mishneh Torah, First Fruits and other Gifts to Priests Outside the Sanctuary",
          "Mishneh Torah, Firstlings",
          "Mishneh Torah, Foreign Worship and Customs of the Nations",
          "Mishneh Torah, Gifts to the Poor",
          "Mishneh Torah, Heave Offerings",
          "Mishneh Torah, Hiring",
          "Mishneh Torah, Human Dispositions",
          "Mishneh Torah, Immersion Pools",
          "Mishneh Torah, Inheritances",
          "Mishneh Torah, Kings and Wars",
          "Mishneh Torah, Leavened and Unleavened Bread",
          "Mishneh Torah, Levirate Marriage and Release",
          "Mishneh Torah, Mourning",
          "Mishneh Torah, Murderer and the Preservation of Life",
          "Mishneh Torah, Nazariteship",
          "Mishneh Torah, Neighbors",
          "Mishneh Torah, Oaths",
          "Mishneh Torah, Offerings for Those with Incomplete Atonement",
          "Mishneh Torah, Offerings for Unintentional Transgressions",
          "Mishneh Torah, One Who Injures a Person or Property",
          "Mishneh Torah, Other Sources of Defilement",
          "Mishneh Torah, Overview of Mishneh Torah Contents",
          "Mishneh Torah, Ownerless Property and Gifts",
          "Mishneh Torah, Paschal Offering",
          "Mishneh Torah, Plaintiff and Defendant",
          "Mishneh Torah, Positive Mitzvot",
          "Mishneh Torah, Prayer and the Priestly Blessing",
          "Mishneh Torah, Rebels",
          "Mishneh Torah, Red Heifer",
          "Mishneh Torah, Repentance",
          "Mishneh Torah, Rest on a Holiday",
          "Mishneh Torah, Robbery and Lost Property",
          "Mishneh Torah, Sabbath",
          "Mishneh Torah, Sabbatical Year and the Jubilee",
          "Mishneh Torah, Sacrifices Rendered Unfit",
          "Mishneh Torah, Sacrificial Procedure",
          "Mishneh Torah, Sales",
          "Mishneh Torah, Sanctification of the New Month",
          "Mishneh Torah, Second Tithes and Fourth Year's Fruit",
          "Mishneh Torah, Service on the Day of Atonement",
          "Mishneh Torah, Shofar, Sukkah and Lulav",
          "Mishneh Torah, Slaves",
          "Mishneh Torah, Substitution",
          "Mishneh Torah, Tefillin, Mezuzah and the Torah Scroll",
          "Mishneh Torah, Testimony",
          "Mishneh Torah, The Chosen Temple",
          "Mishneh Torah, The Sanhedrin and the Penalties within Their Jurisdiction",
          "Mishneh Torah, Theft",
          "Mishneh Torah, Things Forbidden on the Altar",
          "Mishneh Torah, Those Who Defile Bed or Seat",
          "Mishneh Torah, Tithes",
          "Mishneh Torah, Torah Study",
          "Mishneh Torah, Transmission of the Oral Law",
          "Mishneh Torah, Trespass",
          "Mishneh Torah, Vessels",
          "Mishneh Torah, Vessels of the Sanctuary and Those Who Serve Therein",
          "Mishneh Torah, Virgin Maiden",
          "Mishneh Torah, Vows",
          "Mishneh Torah, Woman Suspected of Infidelity",
          "Sefer Chasidim",
          "Sefer HaChinukh",
          "Sefer HaMitzvot",
          "Sefer Mitzvot Gadol",
          "Sefer Mitzvot Katan",
          "Sheiltot d'Rav Achai Gaon",
          "Shulchan Arukh HaRav",
          "Shulchan Shel Arba",
          "Simlah Chadashah"
        ],
        "commentaries": [
          "Chokhmat Shlomo on Shulchan Arukh, Choshen Mishpat",
          "Commentary of Mahari Kurkus and Radbaz on Mishneh Torah, Admission into the Sanctuary",
          "Commentary of Mahari Kurkus and Radbaz on Mishneh Torah, The Chosen Temple",
          "Haggahot Chadashot on Sefer Mitzvot Katan",
          "Haggahot Imrei Barukh on Shulchan Arukh, Choshen Mishpat",
          "Haggahot Kevod Melakhim on Mishneh Torah, Kings and Wars",
          "Haggahot of Radal on Sefer HaParnas",
          "Haggahot Rabbeinu Peretz on Sefer Mitzvot Katan",
          "Lechem Shamayim on Mishneh Torah, The Chosen Temple",
          "Maharam of Padua on Mishneh Torah, Appraisals and Devoted Property",
          "Maharam of Padua on Mishneh Torah, Blessings",
          "Maharam of Padua on Mishneh Torah, Borrowing and Deposit",
          "Maharam of Padua on Mishneh Torah, Creditor and Debtor",
          "Maharam of Padua on Mishneh Torah, Damages to Property",
          "Maharam of Padua on Mishneh Torah, Diverse Species",
          "Maharam of Padua on Mishneh Torah, Divorce",
          "Maharam of Padua on Mishneh Torah, Eruvin",
          "Maharam of Padua on Mishneh Torah, First Fruits and other Gifts to Priests Outside the Sanctuary",
          "Maharam of Padua on Mishneh Torah, Forbidden Foods",
          "Maharam of Padua on Mishneh Torah, Forbidden Intercourse",
          "Maharam of Padua on Mishneh Torah, Foreign Worship and Customs of the Nations",
          "Maharam of Padua on Mishneh Torah, Foundations of the Torah",
          "Maharam of Padua on Mishneh Torah, Gifts to the Poor",
          "Maharam of Padua on Mishneh Torah, Heave Offerings",
          "Maharam of Padua on Mishneh Torah, Hiring",
          "Maharam of Padua on Mishneh Torah, Marriage",
          "Maharam of Padua on Mishneh Torah, Murderer and the Preservation of Life",
          "Maharam of Padua on Mishneh Torah, Nazariteship",
          "Maharam of Padua on Mishneh Torah, Neighbors",
          "Maharam of Padua on Mishneh Torah, Oaths",
          "Maharam of Padua on Mishneh Torah, One Who Injures a Person or Property",
          "Maharam of Padua on Mishneh Torah, Prayer and the Priestly Blessing",
          "Maharam of Padua on Mishneh Torah, Rest on a Holiday",
          "Maharam of Padua on Mishneh Torah, Rest on the Tenth of Tishrei",
          "Maharam of Padua on Mishneh Torah, Robbery and Lost Property",
          "Maharam of Padua on Mishneh Torah, Sabbath",
          "Maharam of Padua on Mishneh Torah, Sales",
          "Maharam of Padua on Mishneh Torah, Shofar, Sukkah and Lulav",
          "Maharam of Padua on Mishneh Torah, Testimony",
          "Maharam of Padua on Mishneh Torah, Theft",
          "Maharam of Padua on Mishneh Torah, Vows",
          "Rishon Letzion on Mishneh Torah, Repentance"
        ],
        "startedCommentaries": []
      },
      "Midrash": {
        "texts": [
          "Bereshit Rabbah",
          "Ein Yaakov",
          "Ein Yaakov (Glick Edition)",
          "Midrash Shmuel",
          "Midrash Tanchuma Buber",
          "Notes and Corrections on Midrash Aggadah",
          "Pesikta Rabbati",
          "Seder Olam Rabbah"
        ],
        "startedTexts": [
          "Bamidbar Rabbah",
          "Devarim Rabbah",
          "Eikhah Rabbah",
          "Esther Rabbah",
          "Kohelet Rabbah",
          "Mekhilta DeRabbi Shimon Ben Yochai",
          "Midrash Lekach Tov",
          "Midrash Tehillim",
          "Pesikta DeRav Kahana",
          "Ruth Rabbah",
          "Ruth Rabbah (Lerner)",
          "Shemot Rabbah",
          "Shir HaShirim Rabbah",
          "Vayikra Rabbah",
          "Yalkut Shimoni on Torah"
        ],
        "commentaries": [
          "Meir Ayin on Seder Olam Rabbah",
          "Midrash Lekach Tov on Ecclesiastes",
          "Midrash Lekach Tov on Lamentations",
          "Midrash Lekach Tov on Ruth",
          "Yaakov Emden on Seder Olam Rabbah"
        ],
        "startedCommentaries": [
          "Midrash Lekach Tov on Esther",
          "Midrash Lekach Tov on Song of Songs",
          "Rashi on Bereshit Rabbah"
        ]
      },
      "Tosefta": {
        "texts": [
          "Tosefta Bava Kamma",
          "Tosefta Bava Metzia",
          "Tosefta Bikkurim",
          "Tosefta Chagigah",
          "Tosefta Challah",
          "Tosefta Eruvin",
          "Tosefta Gittin",
          "Tosefta Horayot",
          "Tosefta Kilayim",
          "Tosefta Maasrot",
          "Tosefta Makhshirin",
          "Tosefta Makkot",
          "Tosefta Meilah",
          "Tosefta Moed Katan",
          "Tosefta Nazir",
          "Tosefta Nedarim",
          "Tosefta Oktsin",
          "Tosefta Orlah",
          "Tosefta Rosh Hashanah",
          "Tosefta Shekalim",
          "Tosefta Sukkah",
          "Tosefta Temurah",
          "Tosefta Tevul Yom",
          "Tosefta Yadayim",
          "Tosefta Zavim"
        ],
        "startedTexts": [
          "Tosefta Arakhin",
          "Tosefta Avodah Zarah",
          "Tosefta Bava Batra",
          "Tosefta Beitzah",
          "Tosefta Bekhorot",
          "Tosefta Berakhot",
          "Tosefta Chullin",
          "Tosefta Demai",
          "Tosefta Eduyot",
          "Tosefta Kelim Batra",
          "Tosefta Kelim Kamma",
          "Tosefta Kelim Metzia",
          "Tosefta Keritot",
          "Tosefta Ketubot",
          "Tosefta Kiddushin",
          "Tosefta Maaser Sheni",
          "Tosefta Megillah",
          "Tosefta Menachot",
          "Tosefta Mikvaot",
          "Tosefta Negaim",
          "Tosefta Niddah",
          "Tosefta Oholot",
          "Tosefta Parah",
          "Tosefta Peah",
          "Tosefta Pesachim",
          "Tosefta Sanhedrin",
          "Tosefta Shabbat",
          "Tosefta Sheviit",
          "Tosefta Shevuot",
          "Tosefta Sotah",
          "Tosefta Ta'anit",
          "Tosefta Tahorot",
          "Tosefta Terumot",
          "Tosefta Yevamot",
          "Tosefta Yoma",
          "Tosefta Zevachim"
        ],
        "commentaries": [],
        "startedCommentaries": []
      },
      "Kabbalah": {
        "texts": [
          "Beur Eser Sefirot",
          "Maggid Meisharim",
          "Megalleh Amukkot on Parashat VaEtchanan",
          "Sefer HaBahir",
          "Sefer Yetzirah Gra Version",
          "Sha'arei Orah",
          "Tikkunei Zohar"
        ],
        "startedTexts": [
          "Asarah Perakim LeRamchal",
          "Sefer Yetzirah",
          "Sha'ar HaGilgulim"
        ],
        "commentaries": [
          "Pri Yitzhak on Sefer Yetzirah Gra Version",
          "Ramban on Sefer Yetzirah"
        ],
        "startedCommentaries": []
      },
      "Tefilla": {
        "texts": [
          "Selichot Nusach Ashkenaz Lita",
          "Selichot Nusach Polin",
          "Shalom Aleichem"
        ],
        "startedTexts": [
          "Lekha Dodi",
          "Pesach Haggadah",
          "Seder Ma'amadot",
          "Selichot Edot HaMizrach",
          "Siddur Edot HaMizrach",
          "Siddur Sefard"
        ],
        "commentaries": [],
        "startedCommentaries": []
      },
      "Machshava": {
        "texts": [
          "Be'er HaGolah",
          "Commentary on Selected Paragraphs of Arpilei Tohar",
          "Derashat Shabbat HaGadol",
          "Derush al HaTorah",
          "Drashot Maharal",
          "Kuzari",
          "Letter to the Ten Lost Tribes of Israel",
          "Midbar Shur",
          "Middot HaRa'ayah",
          "Minchat Kenaot",
          "Netivot Olam",
          "Notes by Rabbi Yehoshua Hartman on Ohr Chadash",
          "Orot HaKodesh",
          "Orot HaTorah",
          "Yesod Mora VeSod HaTorah"
        ],
        "startedTexts": [
          "Eight Chapters",
          "Gevurot Hashem",
          "Ma'amar Hador",
          "Musar Avikha",
          "Nefesh HaChayim",
          "Ner Mitzvah",
          "Netzach Yisrael",
          "Nineteen Letters",
          "Orot",
          "Tiferet Yisrael"
        ],
        "commentaries": [
          "Notes by Rabbi Yehoshua Hartman on Be'er HaGolah",
          "Notes by Rabbi Yehoshua Hartman on Ner Mitzvah",
          "Notes by Rabbi Yehoshua Hartman on Netivot Olam",
          "Notes by Rabbi Yehoshua Hartman on Tiferet Yisrael"
        ],
        "startedCommentaries": []
      },
      "Chasidut": {
        "texts": [
          "Arvei Nachal",
          "Ba'al Shem Tov",
          "Chiddushei HaRim on Torah",
          "Darkhei Yesharim",
          "Divrei Chalomot",
          "Divrei Soferim",
          "Et HaOchel",
          "Keter Shem Tov",
          "Kometz HaMinchah",
          "Likkutei Maamarim",
          "Likutei Moharan",
          "Machshavot Charutz",
          "Maggid Devarav leYaakov",
          "Mekor Mayim Chayim on Baal Shem Tov",
          "Poked Akarim",
          "Resisei Layla",
          "Shivchei HaBesht",
          "Sichat Malakhei HaSharet",
          "Sichat Shedim",
          "Sod Yesharim",
          "Tzidkat HaTzadik",
          "Yismach Moshe",
          "Yisrael Kedoshim"
        ],
        "startedTexts": [
          "Bnei Yissaschar",
          "Chayei Moharan",
          "Maor VaShemesh",
          "Me'or Einayim",
          "Peri HaAretz",
          "Peri Tzadik",
          "Shem MiShmuel",
          "Sippurei Maasiyot",
          "Takanat HaShavin",
          "Tanya",
          "Tiferet Shlomo",
          "Toldot Yaakov Yosef",
          "Tzava'at HaRivash"
        ],
        "commentaries": [],
        "startedCommentaries": []
      },
      "Musar": {
        "texts": [
          "Iggeret HaGra",
          "Iggeret HaRamban",
          "Kav HaYashar",
          "Shevet Musar",
          "Ya'arot Devash I",
          "Ya'arot Devash II"
        ],
        "startedTexts": [
          "Kad HaKemach",
          "Mesillat Yesharim",
          "Orchot Chaim L'HaRosh",
          "Orchot Tzadikim",
          "Pele Yoetz",
          "Sefer HaYashar",
          "Sha'arei Teshuvah",
          "Shekel HaKodesh",
          "Tomer Devorah",
          "Yesod HaYirah"
        ],
        "commentaries": [],
        "startedCommentaries": []
      },
      "Responsa": {
        "texts": [
          "B'Mareh HaBazak Volume I",
          "B'Mareh HaBazak Volume IX",
          "B'Mareh HaBazak Volume V",
          "B'Mareh HaBazak Volume VI",
          "B'Mareh HaBazak Volume VIII",
          "Chazeh Hatenufa",
          "Havot Yair",
          "Iggerot HaRambam",
          "Noda BiYehudah I",
          "Teshuvot HaGeonim",
          "Teshuvot HaRadbaz Volume 2",
          "Teshuvot HaRadbaz Volume 5",
          "Teshuvot HaRadbaz Volume 6",
          "Teshuvot haRashba part IV",
          "Teshuvot haRashba part V",
          "Teshuvot haRashba part VI",
          "Teshuvot haRashba part VII",
          "Teshuvot HaRi Migash",
          "Teshuvot HaRivash",
          "Teshuvot Maharam",
          "Teshuvot Maharik",
          "Teshuvot Maharil",
          "Teshuvot Min HaShamayim",
          "Toratan shel Rishonim"
        ],
        "startedTexts": [
          "B'Mareh HaBazak Volume III",
          "B'Mareh HaBazak Volume IV",
          "B'Mareh HaBazak Volume VII",
          "Epistle of Rav Sherira Gaon",
          "Noda BiYehudah II",
          "Responsa Chatam Sofer",
          "Sefer HaTashbetz",
          "Teshuvot HaRadbaz Volume 1",
          "Teshuvot HaRadbaz Volume 4",
          "Teshuvot haRashba Meyuchas LehaRamban",
          "Teshuvot Maharshal"
        ],
        "commentaries": [
          "Footnotes on Teshuvot haRashba Meyuchas LehaRamban"
        ],
        "startedCommentaries": []
      },
      "Tannaim": {
        "texts": [
          "Tractate Avadim",
          "Tractate Derekh Eretz Rabbah",
          "Tractate Derekh Eretz Zuta",
          "Tractate Gerim",
          "Tractate Kallah",
          "Tractate Kallah Rabbati",
          "Tractate Kutim",
          "Tractate Semachot",
          "Tractate Soferim",
          "Tractate Tzitzit"
        ],
        "startedTexts": [
          "Avot DeRabbi Natan",
          "Megillat Ta'anit",
          "Tractate Mezuzah",
          "Tractate Sefer Torah",
          "Tractate Tefillin"
        ],
        "commentaries": [
          "Gra's Nuschah on Tractate Derekh Eretz Rabbah",
          "Gra's Nuschah on Tractate Derekh Eretz Zuta",
          "Haggahot Ya'avetz on Tractate Derekh Eretz Rabbah",
          "Haggahot Ya'avetz on Tractate Derekh Eretz Zuta",
          "Nachalat Ya'akov on Tractate Derekh Eretz Rabbah",
          "Nachalat Ya'akov on Tractate Derekh Eretz Zuta"
        ],
        "startedCommentaries": []
      },
      "Reference": {
        "texts": [
          "Sefat Yeter"
        ],
        "startedTexts": [],
        "commentaries": [],
        "startedCommentaries": []
      }
    };
    for (const [group, rows] of Object.entries(checkpoint)) {
      for (const title of rows.texts) add(title, group, false, false);
      for (const title of rows.startedTexts) add(title, group, false, true);
      for (const title of rows.commentaries) add(title, group, true, false);
      for (const title of rows.startedCommentaries) add(title, group, true, true);
    }
    for (const title of titles) {
      add(title, window.IYUN_LIB.catalogPlace(title)?.category || 'Other works', commentaries.has(title), false);
    }
    $('machineCount').textContent = 'Machine-assisted · ' + count(works.filter(w => w.started).length);
    function open(group, items, focus) {
      const links = element('div', 'works', '');
      const more = element('button', 'btn', 'Show more');
      more.type = 'button';
      panel.replaceChildren(element('h3', '', group), links, more);
      panel.hidden = false;
      let shown = 0;
      function page() {
        const stop = Math.min(shown + 60, items.length);
        for (; shown < stop; shown++) {
          const work = items[shown];
          const a = element('a', work.started ? 'a' : 'm', '');
          const context = work.group + (work.commentary ? ' · Commentary' : ' · Base text');
          a.append(element('strong', '', work.name), element('span', '', context));
          if (work.started) a.append(element('span', 'chip aichecked', 'Machine-assisted'));
          a.href = work.href;
          a.target = '_blank';
          a.rel = 'noopener';
          links.append(a);
        }
        more.hidden = shown === items.length;
        more.textContent = 'Show more (' + count(items.length - shown) + ' left)';
      }
      more.onclick = page;
      page();
      if (focus) {
        panel.tabIndex = -1;
        panel.focus({ preventScroll: true });
        panel.scrollIntoView({ block: 'start' });
      }
    }
    function draw() {
      const term = clean(query.value);
      const words = term.split(/\s+/);
      const groups = new Map();
      const matches = [];
      for (const work of works) {
        if (kind.value && work.commentary !== (kind.value === 'com')) continue;
        // the library checkpoint has no signed whole works, a daf sign-off cannot approve a whole sefer
        if (status.value === 'person' || (status.value === 'machine' && !work.started)) continue;
        if (!words.every(word => work.search.includes(word))) continue;
        if (!groups.has(work.group)) groups.set(work.group, []);
        groups.get(work.group).push(work);
        matches.push(work);
      }
      clear.hidden = !(term || kind.value || status.value);
      list.replaceChildren();
      panel.hidden = true;
      panel.replaceChildren();
      $('results').textContent = matches.length ?
        count(matches.length) + (matches.length === 1 ? ' distinct work' : ' distinct works') +
        ' across ' + groups.size + (groups.size === 1 ? ' collection' : ' collections') :
        status.value === 'person' ? 'No works have a recorded review by a person yet.' :
        'No titles found. Try a different spelling or clear the filters.';
      for (const [name, items] of groups) {
        items.sort((a, b) => Number(a.commentary) - Number(b.commentary) || a.title.localeCompare(b.title));
        const n = items.filter(w => w.started).length;
        const pct = Number((100 * n / items.length).toFixed(1));
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-expanded', 'false');
        button.setAttribute('aria-controls', panel.id);
        button.append(element('strong', '', name + ' · ' + count(items.length)),
          bar([['a', n], ['m', items.length - n]], true),
          element('span', 'small', pct + '% · ' + count(n) + ' of ' + count(items.length) + ' started'));
        if (n) button.append(element('span', 'chip aichecked', 'Machine-assisted'));
        button.onclick = function () {
          const close = button.getAttribute('aria-expanded') === 'true';
          for (const item of list.children) item.setAttribute('aria-expanded', 'false');
          panel.hidden = close;
          if (!close) {
            button.setAttribute('aria-expanded', 'true');
            open(name, items, true);
          }
        };
        list.append(button);
      }
      if (matches.length && (term || groups.size === 1))
        open(term ? 'Matching sefarim and texts' : matches[0].group, matches, false);
    }
    query.oninput = kind.onchange = status.onchange = draw;
    clear.onclick = function () {
      query.value = kind.value = status.value = '';
      draw();
      query.focus();
    };
    window.IYUN_OPEN_SEARCH = function () { query.focus(); };
    draw();
  }

  var CAT_LABEL = {
    statement: 'Statement',
    proof: 'Proof',
    attack: 'Attack',
    defense: 'Defense',
    question: 'Question',
    answer: 'Answer',
  };
  var STATE_LABEL = {
    r: 'reviewed by a person',
    a: 'AI-checked, waiting on a person',
    i: 'AI flagged problems',
    d: 'draft: needs review',
    m: 'not yet drafted',
  };
  var index = null,
    state = {}; // state = the AI checks that still apply, from annotations/review-state.json

  // draws a stacked bar, decorative bars are hidden from assistive tech, b/c the text next to them gives the numbers
  function bar(parts, decor) {
    var total =
      parts.reduce(function (n, p) {
        return n + p[1];
      }, 0) || 1; // the || 1 keeps an empty tractate from dividing by zero
    var b = document.createElement('div');
    b.className = 'review-bar';
    if (decor) b.setAttribute('aria-hidden', 'true');
    else b.setAttribute('role', 'img');
    parts.forEach(function (part) {
      var i = document.createElement('i');
      i.className = part[0];
      i.style.width = (part[1] / total) * 100 + '%';
      b.append(i);
    });
    return b;
  }
  // draft in the index counts the ai checked ones too so take them back out for the bar
  function partsOf(o) {
    return [
      ['r', o.reviewed],
      ['a', o.aiChecked || 0],
      ['i', o.aiFlagged || 0],
      ['d', o.draft - (o.aiChecked || 0) - (o.aiFlagged || 0)],
      ['m', o.missing],
    ];
  }
  // shares under 1% get one decimal place, so a small but non-zero share does not show as 0%
  function pct(n, t) {
    return t ? ((n / t) * 100).toFixed(n / t < 0.01 && n ? 1 : 0) + '%' : '0%';
  }
  function fetchJson(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw Error(r.status);
      return r.json();
    });
  }
  // drafts are not in the public site, a preview build still has the file, otherwise the server hands it only to accounts on the reviewer list
  function loadDraft(slug) {
    return fetchJson('annotations/' + slug + '.json').catch(function () {
      return fetch('/api/review/drafts/' + encodeURIComponent(slug) + '.json', {
        credentials: 'same-origin',
        cache: 'no-store',
      }).then(function (r) {
        if (r.status === 401) throw Error('Sign in with a reviewer account to load drafts.');
        if (r.status === 403)
          throw Error('This account is not on the reviewer list yet. Ask the maintainers to add it.');
        if (!r.ok) throw Error('No draft for this daf.');
        return r.json();
      });
    });
  }
  // looking at the progress is open to everyone; checking a daf and signing it off needs an account
  var signedIn = new Promise(function (resolve) {
    var C = window.IYUN_CLOUD;
    if (!C || !C.ready) return resolve(null);
    C.ready.then(function (c) {
      resolve(c && c.available && c.user ? c.user : null);
    }, function () {
      resolve(null);
    });
  });
  signedIn.then(function (user) {
    document.body.dataset.reviewer = user ? 'in' : 'out';
    $('reviewGate').hidden = !!user;
    if (user) {
      ['soName', 'drName2'].forEach(function (id) {
        if ($(id) && !$(id).value) $(id).value = user.name || '';
      });
    }
  });
  Promise.all([
    fetchJson('annotations/index.json'),
    fetchJson('annotations/review-state.json').catch(function () {
      return {};
    }),
  ])
    .then(function (res) {
      index = res[0];
      state = res[1] || {};
      showOverall(index.total);
      showQueue();
      showTractates(index.tractates);
      // checking a daf is for signed-in people only
      signedIn.then(function (user) {
        if (user) openFromUrl();
        else askToSignIn();
      });
    })
    .catch(function () {
      $('overallText').textContent =
        'Progress is not available right now (annotations/index.json could not be loaded).';
    });

  function showOverall(total) {
    var all = total.reviewed + total.draft + total.missing;
    var ob = $('overallBar');
    ob.replaceChildren(...bar(partsOf(total)).children);
    ob.setAttribute(
      'aria-label',
      'Reviewed by a person ' +
        total.reviewed +
        ', AI-checked ' +
        (total.aiChecked || 0) +
        ', AI flagged ' +
        (total.aiFlagged || 0) +
        ', other drafts ' +
        (total.draft - (total.aiChecked || 0) - (total.aiFlagged || 0)) +
        ', not yet drafted ' +
        total.missing
    );
    $('overallText').textContent =
      total.reviewed +
      ' reviewed by a person (' +
      pct(total.reviewed, all) +
      '), ' +
      total.draft +
      ' machine-assisted drafts awaiting review (' +
      pct(total.draft, all) +
      '; ' +
      (total.aiChecked || 0) +
      ' of them AI-checked, ' +
      (total.aiFlagged || 0) +
      ' with problems flagged by an AI), ' +
      total.missing +
      ' not yet drafted, out of ' +
      all +
      ' amudim (sides of a page) in the Bavli.';
  }

  // the queue: the first queueSize entries, then a button for the rest
  var shown = 0;
  function showQueue() {
    var q = index.queue || [],
      step = index.queueSize || 50;
    function more() {
      var list = $('queueList');
      q.slice(shown, shown + step).forEach(function (e) {
        var li = document.createElement('li');
        var a = document.createElement('a');
        a.href = 'review.html?tractate=' + encodeURIComponent(e[0]) + '&daf=' + e[1] + '#dr-h';
        a.textContent = e[0] + ' ' + e[1];
        var c = document.createElement('span');
        c.className = 'chip ' + (e[2] === 'a' ? 'aichecked' : e[2] === 'i' ? 'aiflagged' : 'draft');
        c.textContent = STATE_LABEL[e[2]];
        li.append(a, c);
        list.append(li);
      });
      shown = Math.min(q.length, shown + step);
      $('queueMore').hidden = shown >= q.length;
    }
    if (!q.length) {
      $('queueList').textContent = 'Nothing in the queue.';
      return;
    }
    $('queueMore').addEventListener('click', more);
    more();
  }

  function showTractates(tractates) {
    var list = $('tractates');
    tractates.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-expanded', 'false');
      var s = document.createElement('strong');
      s.textContent = t.name;
      var small = document.createElement('span');
      small.className = 'small';
      small.textContent =
        t.reviewed +
        ' reviewed · ' +
        (t.aiChecked || 0) +
        ' AI-checked · ' +
        t.draft +
        ' draft · ' +
        t.missing +
        ' not drafted';
      b.append(s, bar(partsOf(t), true), small);
      b.onclick = function () {
        list.querySelectorAll('button').forEach(function (x) {
          x.setAttribute('aria-expanded', 'false');
        });
        b.setAttribute('aria-expanded', 'true');
        showDapim(t);
      };
      list.append(b);
    });
  }
  // lists the dapim of one tractate and preselects it in the sign-off form
  function showDapim(t) {
    var box = $('dafList');
    box.hidden = false;
    box.replaceChildren();
    var h = document.createElement('h3');
    h.textContent = t.name;
    box.append(h);
    t.dapim.split(' ').forEach(function (entry) {
      var wrap = document.createElement('span');
      wrap.className = 'dr-pair';
      wrap.append(dafLink(t.name, entry), reviewLink(t.name, entry));
      box.append(wrap);
    });
    $('soTractate').value = t.name;
    box.scrollIntoView({ block: 'nearest' });
  }
  // an entry looks like "2a:r", where the letter after the colon is the review status
  function dafLink(tractate, entry) {
    var parts = entry.split(':'),
      a = document.createElement('a');
    a.className = parts[1];
    a.href = 'gemara.html?tractate=' + encodeURIComponent(tractate) + '&daf=' + parts[0];
    a.textContent = parts[0];
    a.title = STATE_LABEL[parts[1]] || '';
    return a;
  }
  // small link next to each daf that opens it for checking (the daf link itself still opens the reader)
  function reviewLink(tractate, entry) {
    var parts = entry.split(':'),
      a = document.createElement('a');
    a.className = 'rv';
    a.href = 'review.html?tractate=' + encodeURIComponent(tractate) + '&daf=' + parts[0] + '#dr-h';
    a.textContent = '✎';
    a.setAttribute('aria-label', 'Review ' + tractate + ' ' + parts[0]);
    return a;
  }

  // checking one daf
  var cur = null; // { tractate, daf, record, words:[{key,word}], ranges: [...], marks: [] }

  // the links beside each daf lead here, and a signed-out visitor has no review section to land on
  function askToSignIn() {
    var p = new URLSearchParams(location.search),
      daf = p.get('daf');
    if (!p.get('tractate') || !/^\d+[ab]$/.test(daf || '')) return;
    $('gate-h').textContent = 'Sign in to review ' + p.get('tractate') + ' ' + daf;
    $('gate-h').tabIndex = -1;
    $('gate-h').focus({ preventScroll: true });
    $('reviewGate').scrollIntoView({ block: 'center', behavior: 'instant' });
  }
  function openFromUrl() {
    var p = new URLSearchParams(location.search),
      tractate = p.get('tractate'),
      daf = p.get('daf');
    if (tractate && /^\d+[ab]$/.test(daf || '')) openDaf(tractate, daf);
  }
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = function () {
        reject(Error('Could not load ' + src));
      };
      document.body.appendChild(s);
    });
  }
  // the daf's hebrew straight from the library files (never changed here), words split the same way scripts/annotation-worklist.mjs does so the keys match the ones in the annotation
  function wordsOf(daf) {
    var keys = window.IYUN_ANNOTATION.tokenKeys(daf),
      strip = /[֑-ׇ]/g;
    var mishnah = (daf.mishnah || '').trim().split(/\s+/).filter(Boolean);
    var first = (daf.perekFirstWord || '').replace(strip, '');
    if (first && mishnah.length && mishnah[0].replace(strip, '').replace(/[.?,:]/g, '') === first)
      mishnah = mishnah.slice(1);
    var words = mishnah.concat((daf.gemara || '').trim().split(/\s+/).filter(Boolean));
    return keys.map(function (key, i) {
      return { key: key, word: words[i] || '' };
    });
  }
  function openDaf(tractate, dafName) {
    var t = index.tractates.filter(function (x) {
      return x.name === tractate;
    })[0];
    $('dafReview').hidden = false;
    $('drName').textContent = tractate + ' ' + dafName;
    $('drStatus').textContent = 'Loading…';
    $('drRanges').replaceChildren();
    if (!t) {
      $('drStatus').textContent = 'Unknown tractate.';
      return;
    }
    $('drOpen').href = 'gemara.html?tractate=' + encodeURIComponent(tractate) + '&daf=' + dafName;
    var textLoad =
      tractate === 'Berakhot'
        ? loadScript('daf-data.js').then(function () {
            return window.IYUN_DAFS;
          })
        : fetchJson('texts/daf/' + t.slug + '.json').then(function (j) {
            return j.dapim;
          });
    Promise.all([
      loadScript('annotation-data.js'),
      textLoad,
      loadDraft(t.slug),
    ])
      .then(function (res) {
        var daf = res[1].filter(function (d) {
          return d.dafEn === dafName;
        })[0];
        var record = res[2].dapim && res[2].dapim[dafName];
        if (!daf || !record) throw Error('No draft for this daf.');
        // a draft for other hebrew than what the library has now can't be checked, same rule as the reader
        var check = window.IYUN_ANNOTATION.validate(daf, record);
        if (check.errors.length)
          throw Error('The draft does not match the Hebrew: ' + check.errors[0]);
        cur = {
          tractate: tractate,
          daf: dafName,
          record: record,
          words: wordsOf(daf),
          marks: record.ranges.map(function () {
            return { ok: null, problem: 'role', note: '' };
          }),
        };
        renderDafReview();
      })
      .catch(function (e) {
        cur = null;
        $('drStatus').textContent = 'Could not open this daf: ' + e.message;
      });
  }
  function renderDafReview() {
    var rec = cur.record,
      ai = state[cur.tractate] && state[cur.tractate][cur.daf];
    var s = $('drStatus');
    if (rec.status === 'reviewed')
      s.textContent =
        'Reviewed by ' +
        rec.reviewer +
        ' on ' +
        rec.reviewedAt +
        '. Anyone can reopen it if a mistake turns up (tell the maintainers).';
    else if (ai)
      s.textContent =
        'Draft. ' +
        ai.actor +
        ' checked it on ' +
        String(ai.at).slice(0, 10) +
        (ai.verdict === 'agrees' ? ' and agreed' : ' and flagged problems') +
        '. That is an AI check, it is still waiting on a person.';
    else s.textContent = 'Draft, nobody has checked it yet.';
    var box = $('drRanges');
    box.replaceChildren();
    var flags = {};
    ((ai && ai.issues) || []).forEach(function (is) {
      (flags[is.range] = flags[is.range] || []).push(is);
    });
    rec.ranges.forEach(function (range, n) {
      var div = document.createElement('div');
      div.className = 'dr-range';
      var a = cur.words.findIndex(function (w) {
          return w.key === range.start;
        }),
        z = cur.words.findIndex(function (w) {
          return w.key === range.end;
        });
      var he = document.createElement('div');
      he.className = 'dr-he';
      he.lang = 'he';
      he.dir = 'rtl';
      he.textContent = cur.words
        .slice(a, z + 1)
        .filter(function (w) {
          return (range.exclude || []).indexOf(w.key) < 0;
        })
        .map(function (w) {
          return w.word;
        })
        .join(' ');
      var meta = document.createElement('div');
      meta.className = 'dr-meta';
      var role = document.createElement('strong');
      role.textContent = n + 1 + '. ' + (CAT_LABEL[range.cat] || range.cat);
      var en = document.createElement('span');
      en.textContent = range.en || '(no explanation)';
      meta.append(role, en);
      div.append(he, meta);
      (flags[n] || []).forEach(function (is) {
        var f = document.createElement('div');
        f.className = 'dr-flag';
        f.textContent =
          'AI flagged the ' +
          is.problem +
          (is.proposedCat ? ' (suggests ' + is.proposedCat + ')' : '') +
          (is.note ? ': ' + is.note : '') +
          (is.proposedEn ? ' Suggested explanation: ' + is.proposedEn : '');
        div.append(f);
      });
      if (rec.status !== 'reviewed') div.append(checkRow(n, div));
      box.append(div);
    });
    updateButtons();
  }
  function checkRow(n, div) {
    var row = document.createElement('div');
    row.className = 'dr-check';
    function radio(label, value) {
      var l = document.createElement('label');
      var r = document.createElement('input');
      r.type = 'radio';
      r.name = 'dr' + n;
      r.value = value;
      r.addEventListener('change', function () {
        cur.marks[n].ok = value === 'ok';
        div.className = 'dr-range ' + (value === 'ok' ? 'ok' : 'problem');
        sel.hidden = note.hidden = value === 'ok';
        updateButtons();
      });
      l.append(r, ' ' + label);
      return l;
    }
    var sel = document.createElement('select');
    sel.setAttribute('aria-label', 'What is wrong with range ' + (n + 1));
    [
      ['role', 'the role'],
      ['boundary', 'where it starts or ends'],
      ['explanation', 'the explanation'],
    ].forEach(function (o) {
      var op = document.createElement('option');
      op.value = o[0];
      op.textContent = o[1];
      sel.append(op);
    });
    sel.hidden = true;
    sel.addEventListener('change', function () {
      cur.marks[n].problem = sel.value;
    });
    var note = document.createElement('input');
    note.type = 'text';
    note.placeholder = 'What should it be?';
    note.setAttribute('aria-label', 'Note for range ' + (n + 1));
    note.hidden = true;
    note.addEventListener('input', function () {
      cur.marks[n].note = note.value;
    });
    row.append(radio('Correct', 'ok'), radio('Problem', 'bad'), sel, note);
    return row;
  }
  // the sign-off needs every range marked correct + a name + the confirm box, the problem report needs at least one problem
  function updateButtons() {
    if (!cur) return;
    var done = cur.record.status !== 'reviewed';
    var all = cur.marks.every(function (m) {
        return m.ok === true;
      }),
      anyBad = cur.marks.some(function (m) {
        return m.ok === false;
      }),
      named = $('drName2').value.trim().length >= 2;
    $('drSignoff').disabled = !(done && all && named && $('drConfirm').checked);
    $('drIssues').disabled = !(done && anyBad && named);
  }
  $('drName2').addEventListener('input', updateButtons);
  $('drConfirm').addEventListener('change', updateButtons);
  $('drSignoff').addEventListener('click', function () {
    var so = {
      tractate: cur.tractate,
      daf: cur.daf,
      reviewer: $('drName2').value.trim(),
      reviewedAt: new Date().toISOString().slice(0, 10),
    };
    var filename = 'signoff-' + so.tractate.replace(/\s+/g, '_') + '-' + so.daf + '.json';
    downloadJson(filename, so);
    $('drMsg').textContent =
      'Downloaded ' +
      filename +
      '. Send it to the maintainers, they apply it from there. The daf stays a draft until they do.';
  });
  $('drIssues').addEventListener('click', function () {
    var issues = [];
    cur.marks.forEach(function (m, n) {
      if (m.ok === false) issues.push({ range: n, problem: m.problem, note: m.note || '' });
    });
    var report = {
      kind: 'human-issues',
      tractate: cur.tractate,
      daf: cur.daf,
      actor: $('drName2').value.trim(),
      verdict: 'issues',
      issues: issues,
      note: '',
    };
    var filename = 'issues-' + cur.tractate.replace(/\s+/g, '_') + '-' + cur.daf + '.json';
    downloadJson(filename, report);
    $('drMsg').textContent =
      'Downloaded ' +
      filename +
      '. Send it to the maintainers, they record it from there.';
  });

  $('signoff').addEventListener('submit', function (e) {
    e.preventDefault();
    var so = {
      tractate: $('soTractate').value.trim(),
      daf: $('soDaf').value.trim().toLowerCase(),
      reviewer: $('soName').value.trim(),
      reviewedAt: new Date().toISOString().slice(0, 10),
    };
    // the daf must look like "2a" and the reviewer name must be at least two characters
    if (
      !so.tractate ||
      !/^\d+[ab]$/.test(so.daf) ||
      so.reviewer.length < 2 ||
      !$('soConfirm').checked
    ) {
      $('soMsg').textContent = 'Please complete every field and confirm your review.';
      return;
    }
    // the sign-off is downloaded, not sent, b/c maintainers apply it with a script
    var filename = 'signoff-' + so.tractate.replace(/\s+/g, '_') + '-' + so.daf + '.json';
    downloadJson(filename, so);
    $('soMsg').textContent =
      'Downloaded ' +
      filename +
      '. Send it to the maintainers; they apply it from there.';
  });
  function downloadJson(filename, data) {
    var blob = new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' }),
      a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
  }
})();
