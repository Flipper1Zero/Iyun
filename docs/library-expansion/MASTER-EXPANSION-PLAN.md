# Iyun Library Expansion — 10× Program

Status: research and inventory baseline  
Branch: `library/10x-expansion-inventory`  
Created: 2026-12-28

## Goal

Build a substantially broader Jewish learning library, with a long-term planning target of **20,000 distinct work records**. This is a target for a curated, useful collection—not a quota to fill with duplicate editions, duplicate volumes, low-quality transcriptions, or titles that cannot be legally distributed.

A work, an edition, a translation, a commentary, and a volume must be represented separately. Counts must state which unit they measure.

## Verified repository baseline

The following facts were checked against the repository's current `main` tree at commit `a4387d19c424389959927c292e2158ca823b044a` on 2026-12-28:

- `src/js/catalog.js` contains **501 top-level shelf entries** across **15 categories**.
- `src/js/catalog-directories.js` contains **93 directory/volume mappings**.
- `scripts/name-resolution.json` contains **1,856 locked Sefaria name-resolution queries**.
- The committed `docs/LICENSES.md` describes a generated library snapshot of **2,071 text records**. Its report is not a fresh build and must be regenerated before using it as a current count.
- The generated `texts/` data directory is not committed in the Git tree. The build script creates it from the Sefaria Export dataset and other configured sources. Therefore the Git repository alone does **not** prove which generated text files currently exist on the live site.
- The build pipeline already distinguishes Hebrew and English editions and records edition-level license metadata. `scripts/maintenance/verify-library.mjs` checks catalog resolution, text availability, outlines, collections, volumes and daf data after a local build.

### Important counting rule

Do not call 501 catalog entries, 1,856 name-resolution queries, or 2,071 generated text records “2,071 distinct sefarim” without reconciling them. They measure different things. The first deliverable must produce a canonical inventory with separate counts for works, editions/languages, volumes, commentaries, and unresolved titles.

## Non-negotiable acquisition and publication policy

1. Keep a candidate in the research backlog even when its license is unknown.
2. Never publish an edition merely because the underlying author or work is old. The digital edition, transcription, translation, annotations, and formatting can have separate rights.
3. Record the exact source URL, edition/version title, stated license, attribution, date checked, and rights decision.
4. Treat missing/blank/ambiguous license metadata as **unverified**. Withhold from publication unless an authorized rights decision explicitly permits it.
5. Distinguish Public Domain, CC0, CC-BY, CC-BY-SA, CC-BY-NC, permission granted, permission requested, unknown, and withheld. Do not silently treat non-commercial licenses as open for every use.
6. Preserve source attribution and license metadata through imports, transformations, translations, offline packs, search indexes and exports.
7. Do not import duplicate editions simply to inflate the library count. Prefer a well-identified canonical edition and retain legitimate alternate editions where they add value.
8. A title is not complete merely because a menu entry exists. Verify real text, structure, coverage, Hebrew/English availability, references and reader compatibility.

## Expansion taxonomy and candidate discovery backlog

The lists below consolidate candidates raised during the seven research passes. They are **discovery candidates**, not verified missing titles. Each must be reconciled against the generated inventory and exact editions before acquisition.

### A. Bavli, daf-side commentaries and source apparatus

- Meiri
- Ran
- Nimukei Yosef
- Tosafot Rid
- Or Zarua
- Mesorat HaShas
- Ein Mishpat / Ner Mitzvah
- Hagahot HaBach
- Mosaf Rashi
- Hagahot Ya'avetz / Tziyyun LeNefesh Chayyah
- Maharsha and additional supercommentaries
- Rashash
- Maadaney Yom Tov
- Penei Yehoshua
- Shita Mekubetzet
- Chiddushei Rabbi Akiva Eiger
- Arukh LaNer
- Ben Yehoyada
- Benayahu
- Tractate-specific Rishonim and Acharonim

### B. Yerushalmi and its commentaries

- Complete Jerusalem Talmud corpus, tractate by tractate
- Penei Moshe
- Korban HaEdah
- Mareh HaPanim
- Sheyarei Korban
- Beur HaGra
- Ridbaz
- Sirilio
- Amudei Yerushalayim
- Noam Yerushalmi
- Additional textual notes, manuscript witnesses and parallel Bavli references

### C. Mishnah, Tosefta and early rabbinic literature

- Tosefta coverage and edition-completeness audit
- Chasdei David
- Minchat Bikkurim
- Tosefta Kifshutah
- Hazon Yechezkel
- Mechilta DeRabbi Yishmael
- Sifra / Torat Kohanim
- Sifrei Bamidbar
- Sifrei Devarim
- Sifrei Zuta
- Midrash Tannaim
- Avot DeRabbi Natan, including recension variants
- Seder Olam Zuta
- Additional minor tractate editions and recensions

### D. Aggadic Midrash and parsha learning

- Midrash HaGadol
- Midrash Aggadah
- Midrash Tadshe
- Midrash Shocher Tov
- Pesikta Zutarta
- Aggadat Bereshit
- Midrash Otiyot Rabbi Akiva
- Additional textual recensions and commentaries on existing Midrashim
- Cross-links among parsha, Midrash, Gemara, halacha and Chassidus

### E. Tanach and Mikraot Gedolot commentary

- Rabbeinu Bachya
- Chizkuni
- Daas Zekeinim
- Meshech Chochmah
- Haamek Davar
- Abarbanel
- Gur Aryeh
- Additional Ramban/Rashi supercommentaries
- Masorah, concordances, cantillation and grammar references
- Coverage audit of every Tanach book and commentary section

### F. Halacha and practical learning

- Magen Avraham
- Taz
- Shach
- Be'er Heitev
- Pri Megadim
- Shaar HaTziyun
- Chayei Adam
- Chochmat Adam
- Ben Ish Chai
- Kaf HaChaim
- Yalkut Yosef
- Shemirat Shabbat Kehilchatah
- Orchot Shabbat
- Piskei Teshuvot
- Halichot Shlomo
- Nishmat Avraham
- Vezot HaBerachah
- Badei HaShulchan
- Contemporary topic collections: Shabbat/electricity, medicine, kashrut, business, tefillah, berachot and technology

### G. Responsa

- Igrot Moshe
- Yabia Omer
- Yechaveh Da'at
- Tzitz Eliezer
- Minchat Yitzchak
- Shevet HaLevi
- Ohr LeTzion
- Rav Pe'alim
- Mishpetei Uziel
- Benei Banim
- Teshuvot Rabbi Akiva Eiger
- Sho'el U'Meshiv
- Terumat HaDeshen
- Mahari Weil
- She'elat Ya'avetz
- Additional Geonic, Rishonic, Sephardic and modern responsa

### H. Chassidus and Chabad

- Torah Ohr
- Likkutei Torah
- Hayom Yom
- Derech Mitzvotecha
- Kuntres HaTefillah
- Kuntres HaAvodah
- Likkutei Sichot
- Igrot Kodesh
- Torat Menachem
- Sefer HaMaamarim collections
- Reshimot
- Likkutei Dibburim
- Sfas Emet
- Kedushat Levi
- Noam Elimelech
- Mei HaShiloach
- Tiferet Shlomo
- Avodat Yisrael
- Netivot Shalom
- Additional Breslov and major Chassidic community collections

### I. Mussar, Hashkafa and Jewish philosophy

- Chovot HaLevavot
- Chafetz Chaim
- Shemirat HaLashon
- Sefer HaMiddot
- Cheshbon HaNefesh
- Michtav MeEliyahu
- Alei Shur
- Madregat HaAdam
- Ohr Yechezkel
- Lev Eliyahu
- Siftei Chaim
- Moreh Nevuchim
- Derech Hashem
- Da'at Tevunot
- Sefer HaIkkarim
- Emunot VeDeot
- Akeidat Yitzchak
- Horeb
- Pachad Yitzchak
- Additional Ramchal, Maharal and Rav Kook works

### J. Kabbalah

- Zohar and Zohar Chadash coverage
- Etz Chaim
- Pri Etz Chaim
- Sha'ar HaKavanot
- Sha'ar HaMitzvot
- Sha'ar HaPesukim
- Klach Pitchei Chochmah
- Adir Bamarom
- Sulam on Zohar
- Ohr HaChamah
- Mikdash Melech
- Yahel Ohr
- Additional Ari, Ramchal and classical Kabbalah works

### K. Sephardic, Yemenite and other learning traditions

- Chazon Ovadia
- Halichot Olam
- Petach HaDevir
- Mo'ed LeKol Chai
- Birkat Hashem
- Chida collections: Shem HaGedolim, Midbar Kedemot, Chaim Sha'al, Yosef Tehillot and others
- Knesset HaGedolah
- Responsa of Maharshdam and Maharit
- Yemenite Tiklalim and Tiklal Etz Chaim
- Midrash HaGadol
- Me'or HaAfelah
- Yemenite commentaries and textual traditions
- Regional nuschaot, minhagim and liturgical traditions

### L. Daily learning and liturgy

- Chitas, Rambam, Sefer HaMitzvot, Mishnah Yomi, Yerushalmi Yomi, Amud Yomi and other learning-cycle support
- Siddurim with commentary
- Siddur Yaavetz
- Seder HaYom
- Machzorim and Haggadot with commentaries
- Mateh Efrayim
- Minhagim collections across communities
- Tehillim commentaries and liturgical explanations

### M. Jewish history and ancient Jewish literature

- Sefer Yosippon
- Josephus: Jewish Antiquities, Jewish War and Against Apion
- Books of Maccabees I and II
- Letter of Aristeas
- Philo's Jewish writings
- Jubilees
- Dead Sea Scrolls editions/translations
- Iggeret Rav Sherira Gaon
- Sefer HaKabbalah
- Historical chronologies and primary sources

### N. Dictionaries, encyclopedias and research tools

- Jastrow Dictionary
- Aruch
- Comprehensive Aramaic Lexicon (research only until redistribution terms are verified)
- Even-Shoshan
- Ben-Yehuda
- Klein's Etymological Dictionary
- Encyclopedia Talmudit
- Encyclopedia Judaica
- Otzar Rashei Teivot
- Biblical and Talmudic concordances
- Hebrew/Aramaic grammar and morphology resources
- Abbreviation and Rashi-script guides

### O. Yeshiva lomdus and advanced learning

- Ketzot HaChoshen
- Netivot HaMishpat
- Avnei Miluim
- Shev Shemata
- Kehillot Yaakov
- Kovetz Shiurim
- Birkat Shmuel
- Sha'arei Yosher
- Chiddushei Rabbi Shimon Shkop
- Chiddushei Reb Chaim HaLevi
- Kovetz He'arot
- Shiurei Rav Shmuel
- Urim VeTumim
- Tekef Kohein
- Mishpat Shalom
- Sugya-specific mareh mekomot, outlines and comparison sheets

## Inventory deliverables

Create and maintain these machine-readable files as the work proceeds:

1. `docs/library-expansion/MASTER-INVENTORY.csv` — one row per canonical work, with linked edition rows where appropriate.
2. `docs/library-expansion/ACQUISITION-BACKLOG.csv` — one row per candidate edition/source, including rights and acquisition status.
3. `docs/library-expansion/CATEGORY-COVERAGE.md` — coverage matrix for each corpus/category, including expected versus present units.
4. `docs/library-expansion/SOURCE-REGISTER.md` — source providers, terms, allowed use, restrictions, contact/permission status and last verification date.
5. `docs/library-expansion/IMPORT-PLAN.md` — batch order, source mappings, import commands, validation and rollback.

Required fields for the master inventory:
- stable work ID
- canonical title
- Hebrew title
- author / attributed author
- category and subcategory
- corpus / tractate / parsha where relevant
- work type (base text, commentary, responsum, translation, reference, learning aid)
- current catalog entry and current generated text ref
- text coverage status (complete, partial, absent, unknown)
- Hebrew / English / other-language availability
- edition identifiers and volume coverage
- related texts and commentary links
- priority and rationale
- source provider and source URL
- exact edition/version title
- license label and license URL/evidence
- attribution requirements
- rights decision and reviewer
- acquisition status
- import/test status
- last checked date

## Work phases and acceptance gates

### Phase 0 — Reproducible baseline
- Identify exact main commit and build environment.
- Run the documented library build in a controlled checkout.
- Capture the generated `texts/names.json`, all `texts/b/*.json`, `texts/daf/*.json`, rights manifest, license report and verification output.
- Record separate counts for catalog entries, unique works, editions, volumes, language versions, commentaries, unavailable items and generated files.
- Verify the current live site's generated inventory separately; do not assume main equals production.
- Preserve build logs and checksums.

### Phase 1 — Reconcile the seven research passes
- Normalize spelling variants and author aliases.
- Match every candidate against catalog entries, directory children, generated titles and commentary indexes.
- Mark each as present-complete, present-partial, present-unlicensed/withheld, absent, duplicate/alias, or unresolved.
- Remove false missing claims and add gaps discovered by actual coverage checks.

### Phase 2 — Broad external discovery
- Compare category-by-category with Sefaria, HebrewBooks, Chabad.org, Open Siddur, Wikisource and other reputable collections.
- Use each provider as a discovery lead, not proof of redistribution permission.
- Discover additional works beyond the seven-pass seed list.
- Record negative results and sources checked so discovery is auditable.

### Phase 3 — Rights and edition research
- Verify each exact digital edition's terms, not merely the underlying work's copyright age.
- Keep unknown-license candidates in the backlog but withheld from publication.
- Request permission for important works when a suitable open edition cannot be found.
- Maintain source credits and provenance at edition/version level.

### Phase 4 — Import batches
- Prioritize high-value, legally usable texts.
- Import in small reproducible batches.
- Validate Hebrew and English independently, structural integrity, completeness, segmentation, references, search, reader rendering and mobile behavior.
- Rebuild indexes and offline packs.
- Do not publish until rights checks and automated validation pass.

### Phase 5 — Reader and study integration
- Link commentaries to exact passages and daf/amud/section references.
- Add cross-corpus links, parallel passages, mareh mekomot and source chains.
- Keep personal notes, bookmarks, chazarah and progress attached to stable references.
- Clearly label draft, machine-generated, unreviewed and human-reviewed material.

### Phase 6 — Repeatable growth
- Add a repeatable discovery and gap-report process.
- Re-run the inventory and rights reports on every library release.
- Track growth by unique works and useful coverage, not raw file count.
- Continue beyond 20,000 when quality and rights permit.

## Initial priorities

1. Reproducible full generated-library inventory.
2. Complete daf-side commentary and reference coverage.
3. Yerushalmi corpus and commentaries.
4. Core halacha and major practical halacha.
5. Chassidus, especially major Chabad collections and other major schools.
6. Mussar and Jewish thought.
7. Responsa, including Sephardic and modern collections.
8. Tosefta and halachic Midrash.
9. Yeshiva lomdus and masechta-specific collections.
10. Reference works, dictionaries and learning aids.
11. Liturgy, minhagim, history and ancient Jewish literature.

## Current blockers / limits

- The repository tree does not contain generated `texts/` data, so the current complete live inventory has not yet been measured from this checkout.
- `docs/LICENSES.md` is a historical generated report and must be rebuilt.
- Some important candidates are modern copyrighted works or editions with unclear digital rights.
- Some external collections are useful for discovery but do not grant redistribution rights.
- No new text should be published from this plan until exact source editions and rights are checked.

## Definition of done for the first inventory milestone

The first milestone is complete only when:
- The generated library has been built from a pinned source snapshot.
- The full generated inventory is captured and counted using clearly defined units.
- All seven-pass candidates have a verified status against that inventory.
- The first expanded candidate set has source and rights evidence.
- The resulting CSVs and coverage report are committed with reproducible commands.
