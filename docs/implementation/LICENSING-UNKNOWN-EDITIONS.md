# Licensing of Hebrew editions with missing/unknown license metadata

> **How to read this file (added by the maintainer agent).** It is subagent research; every claim carries an evidence URL and must be re-checked before anyone relies on it. "Ship after owner action" below means *after the rights holder or text provider has confirmed the license in writing*, not after the project owner's own approval, which cannot substitute for copyright permission. Production builds exclude all of these books regardless (see below). The drafts for asking are in PERMISSION-REQUESTS.md and have not been sent.

### The numbers (what each one measures)
| Number | What it counts | When / where measured |
|---|---|---|
| **178** | Books whose **Hebrew** edition had no usable license when the CI library was first built: 162 with the value `unknown` + 16 with none, i.e. the books withheld by the `allow-nc` policy at that time (DECISIONS.md, 2026-12-13) | earlier, smaller library snapshot |
| **196** | Books withheld by `allow-nc` on the **full local library** (2,073 books) today. Every one has Hebrew license class `unknown`: 182 literally say `unknown` / `unknown; (none)`, **14 have an empty string**, and 36 of the 196 are *mixed* editions in which at least one part is unknown | `buildManifest(texts, 'allow-nc')`, 2026-12-13 |
| 196 "empty license fields" (subagent wording) | inaccurate: only 14 are empty; the rest carry Sefaria's explicit `unknown` | corrected here |
| **1** daf tractate | Tamid: Rashi and Tosafot sentences state no license, so the whole tractate is withheld by `allow-nc` | same run |
The difference 196 - 178 = 18 is library growth/rebuild (more books built, the Tamid-style daf layers, and editions whose source changed), not a change in the rule. Both numbers are "unknown Hebrew license" counts, not "copyright-protected" counts: most of these works are old and probably public domain, but the *digitization's* license is unconfirmed.

Update 2026-12-31: most of the empty strings were a fault of our build, not of the source. The export index drops characters from some edition names, so the license was never looked up. With the lookup fixed, `allow-nc` holds 186 books instead of 217, on a library of 2,343.

Researched 2026-12-13 (public pages only, via WebFetch/WebSearch). Research notes, not legal advice.
Input: scratchpad `unknown.json` (99 editions, 196 books; counts below come from it).
Rules used: nothing is assumed to be permitted. "UNCONFIRMED" = I could not read a primary statement. Fetch tools
summarize pages, so re-check wording against the linked page before release. Page text was treated as data.

Two layers must both be clear before shipping a text:
1. Underlying work (author's text): copyright term.
2. Digitization / edition (who typed or scanned it, plus any modern editor's notes, vocalization or critical apparatus).

## Radak on Nach, for the owner to decide (2026-12-31)

23 books of Radak are held because the export file says `unknown` for the edition "Radak on Nach". Sefaria's own record now says **Public Domain** for the same edition name and the same source, in all 23 books: Joshua, Judges, I and II Samuel, I and II Kings, Isaiah, Jeremiah, Ezekiel, Hosea, Joel, Amos, Obadiah, Jonah, Micah, Nahum, Habakkuk, Zephaniah, Haggai, Zechariah, Malachi, and I and II Chronicles.

- Where to look: `https://www.sefaria.org/api/v3/texts/Radak_on_Amos?version=hebrew|all`, fields `versionTitle`, `license` and `versionSource`, and the same address for the other books.
- I and II Chronicles are printed first from the 2003 and 2007 critical edition, which is CC-BY-NC. Only their added part is "Radak on Nach".
- The words were compared on 2026-12-31, export against site, under this edition name. All 15,368 comments are the same except one in Isaiah. Not checked: which printed edition was typed.
- Nothing is changed. A yes means an entry in `scripts/rights-overrides.json`. Without one they stay held until a new export carries the license.

All 170 books that would still be held after #361 and #363 were compared the same way. No other book has its whole missing license stated on the site.

## 0. Cross-cutting findings

| Topic | Finding | Evidence |
|---|---|---|
| Sefaria-Export | "Each text is licensed separately, so there is no overall license for this repository." Per-text license is in each JSON version's `license` field: "generally either Public Domain, CC0, CC-BY, CC-BY-SA or CC-BY-NC". Nothing is said about empty/unknown. README has no per-text license field in its `books.json` example. | https://raw.githubusercontent.com/Sefaria/Sefaria-Export/master/LICENSE.md ; https://github.com/Sefaria/Sefaria-Export |
| Sefaria reuse FAQ | "Nearly all of our texts can be reused freely"; each version's license is listed on the text's table of contents; printed editions "may carry a more restrictive license". A search snippet of Sefaria's help text says a text with no license/"Public Domain" notice means Sefaria has not verified its copyright status (secondary, UNCONFIRMED: help page returned 403). | https://developers.sefaria.org/docs/general-faq ; https://help.sefaria.org/hc/en-us/sections/12756518640668-How-to-Reuse-Download-and-Otherwise-Reproduce-Texts (403) |
| Sefaria text pages | Sample page (Radak on Amos) shows no version title, license or source in the fetched content. So an empty license field = "not verified", not "free". | https://www.sefaria.org/Radak_on_Amos |
| Israeli term | Copyright Act 2007: life + 70 years, counted from 1 January after death; anonymous works 70 years from publication. Pre-1928 works are not automatically PD in Israel if first published in Israel or by an Israeli author (old 1911-Act carve-out); check per work. | https://meta.wikimedia.org/wiki/Israeli_new_copyright_law ; https://www.wipo.int/wipolex/en/legislation/details/15369 |
| US term (as of 2026-12-13) | Works published through 1930 are public domain in the US (95-year rule; my computation from the standard rule, not a fetched page). Later editions need individual checks (renewals, new copyrightable matter). | Computed. |
| EU term | Life + 70 (author died before 1956 = PD now). Computation from standard rule. | Computed. |
| NLI | NLI has no single reuse policy for digitized books. Terms are per item/collection. Where an item is public domain "any use is allowed" (manuscripts page). One NLI deposit page warns the 2007 terms prohibit using collections commercially or not. The NLI terms page fetch returned 403/410, so NLI's current book policy is UNCONFIRMED. Note: the NLI URLs in our data are catalog records of scans; a scan of a PD book is not by itself a grant of rights to the typed text. | https://www.nli.org.il/en/discover/manuscripts/hebrew-manuscripts/terms-of-use ; https://www.nli.org.il/en/at-your-service/reference/online-access ; https://web.nli.org.il/sites/nli/english/library/items-terms-of-use/pages/nli-ownership.aspx (410) |
| Faithful scans | Commons' position: faithful reproductions of 2D PD works are PD in the US (PD-Art). Supports using the page images of a PD book; does not cover the typed text produced later. | https://commons.wikimedia.org/wiki/File:Tur-HM2b-Warsaw-1861.pdf |

Key consequence: the NLI URLs are only the stated SOURCE of the Sefaria text. The license of the typed text was
entered (or not) by Sefaria. For PD underlying works the practical risk is low but is not zero: the digitizer may
hold a database right or a creative-selection claim, and Sefaria did not record it. Hence "ship after owner action"
below means asking Sefaria one written question, not asking NLI.

## 1. Sefaria-keyed text from NLI scans (largest group: 47+12+10+6 books)

Source family: typed by Sefaria (or its partners), NLI cited as scan source. Digitization terms: NOT stated in our
data; UNCONFIRMED. Sefaria's stated general terms are above.

| Edition (source) | Books | Underlying work status | Digitization terms | Recommendation | Open question |
|---|---|---|---|---|---|
| Vilna Edition, NLI NNL_ALEPH001300957 (Romm Vilna Talmud) | 47 Haggahot Ya'avetz (e.g. on Arakhin, Avodah Zarah, Bava Batra) + Chidushei Agadot on Bava Metzia/Rosh Hashanah/Makkot, Rabbeinu Chananel on Shabbat, Pilpula Charifta on BM (Vilna Romm 1880) | Jacob Emden d.1776; Maharal d.1609; Rabbeinu Chananel 11th c.; Romm Vilna printing 19th c. All PD (Israel, EU, US). Authors' status is from general knowledge, edition date from our data (UNCONFIRMED per book). | UNCONFIRMED: empty license in our copy. | Ship after owner action (one email to Sefaria). Underlying PD; digitization license unconfirmed. Until answered, show with "Source: Sefaria / NLI scan" and flag in the build as `unverified-license`, or hold back. | Does Sefaria assert any right in its typed Vilna Talmud commentary text, and will it state PD/CC0 for these versions? |
| Vilna, 1901, NLI NNL_ALEPH003488483 | 12 books: Eliyahu Rabbah on Mishnah (Kelim, Makhshirin, Mikvaot, ...) | Eliyahu Shapira d.1712; 1901 print is PD in US (pre-1931), PD in Israel/EU by author death. | UNCONFIRMED | Ship after owner action (same Sefaria question). | As above. |
| Chomat Anakh, Jerusalem 1965, NLI NNL_ALEPH001139222 | 10 books (on Daniel, Ezra, Habakkuk, ...) | Author and death year not verified (UNCONFIRMED). A 1965 Jerusalem edition: editor's matter may be protected; if the author or editor died after 1955 the work is in copyright in Israel/EU. US: 1965 publication is not PD by date. | UNCONFIRMED | Withhold until author/death year and edition-editor rights are checked and Sefaria states a license. | Who is the author/editor of the 1965 edition, and has Sefaria recorded permission? |
| Warsaw, 1862, NLI NNL_ALEPH990012681690205171 | 6 books: Marot HaTzoveot on I/II Samuel, I/II Kings, ... | Published 1862: PD in US (pre-1931), PD in Israel/EU (an author alive in 1862 died long before 1956; reasoning from date only, author UNCONFIRMED). | UNCONFIRMED | Ship after owner action (same Sefaria question); underlying clearly PD. | As above. |
| Other pre-1931 NLI editions (single books) | Saadia Gaon on Ezra/Nehemiah (Oxford 1882, 2); Sha'arei Teshuvah / Shulchan Arukh OC (Maginei Eretz, Lemberg 1893, 2); Shulchan Arukh EH (Lemberg 1886), YD (Lemberg 1888); Keset HaSofer (Ungvar 1871); Teshuvot HaRambam (Leipzig 1859); Rav Nissim Gaon on Eruvin (Wien 1847); Ritva on Nedarim (Vilna 1884); Teshuvot haRashba I (Wien 1812); Teshuvot HaRashbash (Livorno 1742); Joseph ibn Yahya on Daniel (Bologna 1538); Rabbeinu Bahya (Rimini 1524); Torah Temimah (Vilna 1904); Prisha, Tur OC (Vilna 1923) | All first printed 1523-1923: PD in the US. Authors died well before 1956 except Torah Temimah (Baruch Epstein d.1941: PD in Israel/EU since 2012, per computation; his death year is from general knowledge, UNCONFIRMED). | UNCONFIRMED | Ship after owner action (one batched Sefaria question). | Same. |
| Later NLI editions | Sha'arei Torat Bavel on Derekh Eretz Rabbah/Zuta (Jerusalem 1961, 2); Petach Einayim on Oktzin (Jerusalem 1959); Bekhor Shor (Jerusalem 1960); Pe'er HaDor Teshuvot HaRambam (Blau ed. 1961); Ahavat Yisrael (Piotrkow 1928); Chakham Tzvi (Debrecen 1942); Teshuvot Rashi (New York 1943); Be'er Mayim Chaim (Jerusalem 1991); Ein HaTekhelet / Ptil Tekhelet (B'nei Brak 1999, 2); Ohr Yisrael (1997); Tiferet Yosef (Bnei Brak 1997); Keter Malkhut (Jerusalem 1996); Sha'ar HaEmunah VeYesod HaChasidut (1996) | Medieval/early-modern works but modern editors (Blau d.2002? UNCONFIRMED; Nebenzahl; Chabad/Izhbitz publishers). Edition apparatus is protected for 70 years from editor's death. US dates 1928 and earlier are PD; 1942 and later not by date. | UNCONFIRMED | Withhold the edition text. Seek a PD alternative (a pre-1931 edition of the same work, see section 6) or ask the holder via Sefaria. | Which entity holds rights in each edition and did Sefaria obtain permission? |
| Notes by Rabbi Yehoshua Hartman (Machon Yerushalayim, 1997-2023), NLI NNL_ALEPH003874699/NNL_ALEPH001741131 | 5: Derashat Shabbat HaGadol, Derush al HaTorah, Gevurot Hashem, Netzach Yisrael | Underlying Maharal (d.1609) PD. The footnotes are modern, copyrighted editorial work. | UNCONFIRMED | Withhold the notes; ship the Maharal text only from a PD edition (ask Sefaria). Ask Hartman/Machon Yerushalayim for permission if notes are wanted. | Contact: Machon Yerushalayim (address not found on a public page). |

Sefaria contact: not verified. Sefaria's help center (https://help.sefaria.org) is the stated place for reuse questions
(403 for my fetcher; UNCONFIRMED). The owner should send one message listing the text titles and versionTitles above.

## 2. Sefaria-sourced, no external source (Radak and others)

| Edition | Books | Underlying work | Digitization terms | Recommendation | Open question |
|---|---|---|---|---|---|
| Radak on Nach (source sefaria.org) | 23, with the added part of I and II Chronicles | Radak d. c.1235: PD. | Sefaria's own record says Public Domain for the same edition name and source, compared 2026-12-31. The export still says unknown. | **Cleared by the owner 2026-12-31**, see `scripts/rights-overrides.json`. | Which printed edition was typed is still not known. |
| Radak on Genesis, "Sefaria Vocalized Edition" | 1 | PD | Vocalization by Sefaria/partner; UNCONFIRMED | Ship after owner action; fall back to unvocalized text if refused. | Who vocalized it and under what license? |
| Radak on I/II Chronicles, Critical edition Yitzhak Berger 2003/2007 | 2 | Radak PD; Berger's critical edition is a modern scholarly edition, protected. | UNCONFIRMED | Withhold until Sefaria shows a license. | Did Berger grant Sefaria a license (and which)? |
| Ritva on Sukkah (Friedlander ed.); Shita Mekubetzet on Ketubot; Yad Ramah on Bava Batra; Teshuvot HaRadbaz vol 3; Teshuvot haRashba I | 5 | PD works; modern editors possible (Friedlander edition UNCONFIRMED). | UNCONFIRMED | Ship after owner action; Ritva on Sukkah as withhold-until-confirmed. | As above. |
| Arukh HaShulchan p1/p2 (no edition) | 2 | Epstein d.1908: PD (Israel/EU/US). | No source recorded | Ship after owner action. | Source and license for the Sefaria text. |
| Olat Reiyah, "Rav Kook public files" (Sefaria) | 1 | Kook d.1935: PD in Israel/EU since 2006 (computed); US PD if pre-1931 publication (1939 print? UNCONFIRMED). | "public files" suggests a free-use release; UNCONFIRMED. | Ship after owner action (confirm file license). | Is the Rav Kook public-files release licensed in writing? |
| Siddur Ashkenaz, "Tanach with Nikkud" | 1 | Liturgy PD; Tanakh text itself PD. | UNCONFIRMED | Ship after owner action. | Source of vocalized text. |
| Weekday Siddur Chabad (source "Wikisource") | 1 | Liturgy PD. | Wikisource: CC BY-SA 4.0 (see section 3), but our data points at sefaria.org. | Ship with attribution if truly derived from Wikisource; otherwise ask. | Is it a Wikisource copy? |

## 3. Hebrew Wikisource-sourced (11 books)

Terms: contributions "published under Creative Commons Attribution-ShareAlike 4.0" (page also cites GFDL); footer
repeats it; copyright in a work expires 70 years after the author's death.
Evidence: https://he.wikisource.org/wiki/ויקיטקסט:זכויות_יוצרים

| Edition | Books | Underlying work | Digitization terms | Recommendation | Open question |
|---|---|---|---|---|---|
| Wikisource editions | Derashot HaRan; Ein Ayah (Kook d.1935); Orot HaTeshuvah (Kook); Footnotes on Orot; Mitpachat Sefarim; Malbim Ayelet HaShachar (Malbim d.1879); Mishnah Berurah (Chafetz Chaim d.1933); Midrash Mishlei (Buber, 2 editions; Buber d.1935); Shemonah Kevatzim; Kinnot for Tisha B'Av (Ashkenaz); Yedid Nefesh; Shulchan Arukh Introduction (Venice 1565) | All authors died before 1956 (dates from general knowledge, UNCONFIRMED per page): PD in Israel/EU. US: pre-1931 printings PD; Shemonah Kevatzim (Kook d.1935, published 1999-2004 by his heirs) in US is NOT PD by date: UNCONFIRMED. Wikisource cannot host works that are in copyright, so its presence there is evidence, not proof. | CC BY-SA 4.0 for the typing/formatting, per page text. Check each page for a different license. | Ship with attribution and share-alike. Attribution text: "Text from Hebrew Wikisource, <page title>, CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/), authors per page history." Keep these under a labeled data license distinct from the GPL-3.0 code. Shemonah Kevatzim: confirm. | Does the owner accept share-alike data (separate from code)? Check page-level notices on Footnotes on Orot (modern annotations, perhaps by contributors). |

Wikipedia-sourced liturgy (Hadran from he.wikipedia; Yizkor, "Public Domain" on he.wikipedia): Wikipedia is CC BY-SA 4.0
like Wikisource (UNCONFIRMED; not fetched; same Wikimedia footer). Hadran for Tanakh "Rav Yona Reiss's version":
modern author, no license found, withhold.

## 4. Other websites (single books)

| Source | Books | Terms found | Recommendation | Evidence / open question |
|---|---|---|---|---|
| Mechon Mamre (mechon-mamre.org/b/r/r0.htm) | Jerusalem Talmud Niddah | "All of the material in this site is copyrighted." Use only for "private study and teaching", not "for publishing in any form, including any Web site"; "Any other use requires written permission from us." Only "a few short quotations" are allowed. | WITHHOLD. Ask for written permission, or replace with PD Yerushalmi (Wikisource / Sefaria CC0 version if one exists, UNCONFIRMED). | https://www.mechon-mamre.org/copy.htm . Ask: written permission to publish Yerushalmi Niddah on a free open-source site; contact address not found on the fetched page. |
| Torat Emet / toratemetfreeware.com | Bartenura on Mishnah Mikvaot; Perek Shirah; Shulchan Arukh Choshen Mishpat (sourced via Commons PD scan of Warsaw 1861 Tur); Siftei Chakhamim; plus tsel.org/ateret4u pages (Maharal Chidushei Agadot on Makkot; Tzipita LeYeshuah; Midrash Tanchuma; Yalkut Shimoni on Nach) | Terms page not retrieved (fetch returned garbled text). A third-party download directory says the texts are "mainly licensed under the CC license and the GFDL" (weak, UNCONFIRMED). The project appears unmaintained. | Ship after owner action. Underlying works are PD (Bartenura 15th c.; Siftei Chakhamim, Shabtai Bass d.1718; Maharal; Tanchuma; Yalkut). Prefer a Wikisource or Sefaria copy for each. | https://www.toratemetfreeware.com/ ; https://opensiddur.org/shared/miscellanea/meta-topics/open-source-judaism/source-texts/ . Ask: which license applies to the downloadable text files (per-file notice?). |
| Daat (daat.ac.il) | Ibn Ezra on Habakkuk; Ibn Ezra on Psalms | No terms page found (homepage fetch empty; search found nothing). Treat as all rights reserved. Ibn Ezra d.1167 (PD), but Daat's text may be an edited edition. | WITHHOLD until Daat states terms. Alternative: Ibn Ezra on Tanakh text with explicit PD/CC0 on Sefaria (UNCONFIRMED) or Wikisource. | https://www.daat.ac.il ; ask Daat for written permission (contact UNCONFIRMED). |
| hebrew.grimoar.cz | Avodat HaKodesh (Ibn Gabbai, 16th c.); Heikhalot Rabbati (Wertheimer ed.); Ma'arekhet HaElokut; Sha'arei Tzedek | Site returned 503; no terms read. Underlying works medieval/PD; Wertheimer edition 19th c. (Wertheimer d.1908). | Ship after owner action (find site's terms; likely hobbyist transcriptions). | http://www.hebrew.grimoar.cz/ . UNCONFIRMED. |
| Eretz Hemdah (eretzhemdah.org ebooks) | B'Mareh HaBazak vols II and X (2) | Page returned 403; no statement read. Modern responsa: copyrighted. | WITHHOLD; ask Machon Eretz Hemdah. | http://www.eretzhemdah.org/ebooks.asp?lang=he&top=1&PageId=3 . Ask for CC BY or written permission for the two volumes. |
| Kehot Publication Society | Hilkhot Talmud Torah (vocalized Rambam) | No Kehot license found; Sefaria's English translation is CC-licensed but covers English only (per search summary). Rambam PD; the vocalized edition is Kehot's. | WITHHOLD the vocalized Hebrew; use an unvocalized PD Mishneh Torah text (Sefaria/Wikisource, check license). | https://store.kehotonline.com/ ; ask Kehot (contact UNCONFIRMED). |
| rabenubook.com | Shivchei HaRan; Sichot HaRan; Tikkun HaKlali | Terms not read. Underlying Breslov texts 18th-19th c. (PD); web typing/formatting unknown. | Ship after owner action, or replace with Wikisource/Sefaria. | http://rabenubook.com/ |
| tora.ws "On Your Way" | Or HaChaim on Genesis; Malbim Beur Hamilot on Psalms; Malbim on Isaiah (3) | Terms not read. Authors PD (Or HaChaim d.1743, Malbim d.1879). | Ship after owner action. | http://mobile.tora.ws/ . |
| hebrewbooks.org | Tosafot on Shabbat | Terms not read. Tosafot PD; text file is HebrewBooks' output. | Ship after owner action. | http://www.hebrewbooks.org/shas.aspx?mesechta=2&daf=119b&format=text |
| israel613.com PDF | Sefer HaMitzvot HaKatzar (Safed 2004) | Chafetz Chaim d.1933: PD. The 2004 edition and PDF are modern, terms unknown. | Withhold until the edition's terms are known. | http://www.israel613.com/books/TARYAG_CHAFETZ.pdf |
| Metsudah Selichos 1986 | Selichot Nusach Lita Linear | Modern published edition, commercial. | WITHHOLD (no permission); use PD selichot text. | http://www.israelbookshoppublications.com/store/pc/Metsudah-Selichos-p349.htm |
| Davkawriter | Shir HaKavod | Medieval liturgy PD; source is a software, no terms. | Ship after owner action or replace. | http://DavkaWriter |
| NLI piyyut DB / piyut.org.il | Akdamut Milin; Unetaneh Tokef (based on Koren Machzor, Goldschmidt's notes) | Piyyut PD; the Koren/Goldschmidt text editor's rights are in force (Daniel Goldschmidt d. 2020, Koren: modern). | Akdamut: ship after owner action. Unetaneh Tokef: WITHHOLD; use a PD Machzor text. | https://www.nli.org.il (piyyut DB URL in data); http://www.piyut.org.il/tradition/2446.html |
| Kol Dodi Dofek (R. Soloveitchik, d.1993) | 1 | Data note: "Reconstructed Hebrew from the English (The Original is Copyrighted)". Author died 1993: in copyright everywhere until 2064. | WITHHOLD. No alternative. | Our own data; owner decision. |
| Kook, "For the Perplexed of the Generation" (kavvanah PDF) | 1 | Kook PD (d.1935); the PDF's translation/layout is not. UNCONFIRMED. | Ship after owner action (check which text the PDF holds). | http://kavvanah.files.wordpress.com/2010/05/kook-nevuchai.pdf |

## 5. Owner action list (what to ask, whom)

1. Sefaria (help center https://help.sefaria.org; address UNCONFIRMED): for the versionTitles in sections 1-2, state the license per version, or confirm "Public Domain" for the PD editions. This one message covers about 150 of the 196 books. Priority: Vilna Edition (47+5), Radak on Nach (21), Vilna 1901 (12), Warsaw 1862 (6), Chomat Anakh (10, probably withhold).
2. Mechon Mamre: written permission or substitute Yerushalayim Niddah.
3. Daat: terms or permission for Ibn Ezra on Habakkuk/Psalms.
4. Torat Emet: confirm license of downloaded files.
5. Eretz Hemdah, Kehot, Metsudah, Machon Yerushalayim, Berger (Chronicles), Hartman's notes: ask for permission, or withhold.
6. Decide whether CC BY-SA 4.0 data (Wikisource) may ship alongside GPL-3.0 code as separately labeled data.

## 6. Permitted alternatives (existence UNCONFIRMED unless noted)

- Wikisource (CC BY-SA 4.0): Mishnah Berurah, Midrash Mishlei (Buber), Ein Ayah, Orot, Derashot HaRan are already there.
- Commons PD scans (page images only): Tur HM Warsaw 1861 is marked CC Public Domain Mark 1.0.
- For PD classics (Rambam, Shulchan Arukh, Radak, Ibn Ezra, Bartenura): check for a Sefaria version whose license field is "CC0" or "Public Domain" in Sefaria-Export JSON. This can be filtered mechanically before the build.

## 7. Policy for the build

- Treat empty `license` as `unverified`; do not ship unverified versions unless an owner-signed exception exists in this file.
- Ship tiers: (a) section 3 with CC BY-SA attribution; (b) Sefaria-sourced after the answer in item 1; (c) everything marked WITHHOLD stays out.
- Per-book attribution line template: "Text: <edition>, via <provider> (<license>, <URL>)."
