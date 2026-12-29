# Library import plan

## Objective

Expand the usable, rights-cleared library toward 20,000 distinct works while preserving exact editions, attribution, source references, user data and current reader behavior. The 20,000 target is a planning target, not a reason to add duplicates or low-quality records.

## Current baseline

See `BASELINE-REPORT.md`, `MASTER-INVENTORY.csv`, `ACQUISITION-BACKLOG.csv` and `RIGHTS-BASELINE.md`. The generated snapshot contains 2,214 title-index entries, 2,216 book JSON files including split parts, 36 daf tractates and 5,224 amud records. The first candidate backlog has 181 works; its title matching is preliminary.

## Batch order

### Batch 0 — inventory and gap reconciliation
- Map all 501 menu entries and 93 directory mappings to exact generated titles, child volumes and slugs.
- Reconcile the 13 unavailable catalog entries.
- Reconcile all 181 candidates against canonical titles, Hebrew title variants, alternate transliterations, volume collections and commentary indexes.
- Distinguish absent, partial, present-but-withheld, duplicate/alias and unresolved.
- Create expected-coverage lists for Tanach, Mishnah, Bavli, Yerushalmi and Tosefta.

### Batch 1 — Bavli commentary and page apparatus
- Fill verified source gaps in Rashi and Tosafot first, then Meiri, Ran, Nimukei Yosef, Tosafot Rid, Maharsha-family works, Rashash, Penei Yehoshua, Shita Mekubetzet, Ein Mishpat/Ner Mitzvah and Mesorat HaShas.
- Store each commentary as its own edition/work with exact amud/segment anchors.
- Do not infer a missing commentary from a title listing. Record the exact tractates/amudim covered.
- Keep source apparatus (Ein Mishpat, Mesorat HaShas, Gilyon HaShas, page markers) separate from commentary prose.

### Batch 2 — Yerushalmi
- Verify tractate-by-tractate completeness, including the distinct status of Shekalim.
- Acquire base text and commentaries such as Penei Moshe, Korban HaEdah, Mareh HaPanim, Sheyarei Korban and Ridbaz.
- Preserve edition differences, section numbering and links to parallel Bavli passages.

### Batch 3 — Tosefta and halachic Midrash
- Audit every tractate and edition; then Mechilta, Sifra/Torat Kohanim, Sifrei Bamidbar/Devarim, Sifrei Zuta and Midrash Tannaim.
- First catalog batch completed: Mekhilta DeRabbi Yishmael, Sifrei Bamidbar, Sifrei Devarim and Sifrei Zuta are present in the generated index and passed catalog, alignment, mark-cleanup and annotation checks. Sifra remains in the research backlog but is not cataloged because the sampled Hebrew edition has unknown rights and failed the strict alignment gate.
- The four additions have exact edition-level PD/CC/NC signals documented in `VERIFIED-SOURCE-LEADS.md`; production uses `allow-nc` and retains attribution/ShareAlike obligations.
- Treat recensions and modern scholarly editions separately.

### Batch 4 — Practical halacha and responsa
- Prioritize major commentaries on Shulchan Arukh, Mishnah Berurah and high-use practical halacha.
- Add major responsa collections across Ashkenazi, Sephardi, Yemenite and Chassidic traditions.
- For modern works, require explicit edition-level permission or a clearly reusable edition.

### Batch 5 — Chassidus, Mussar, Machshava and Kabbalah
- Add major Chabad and other Chassidic collections, classic Mussar, Jewish philosophy and classical Kabbalah.
- Preserve school, author, era, volume, language and edition metadata.
- Avoid collapsing distinct works under a generic author/collection record.

### Batch 6 — Sephardic, Yemenite, liturgy and minhagim
- Prioritize underrepresented communities and nuschaot.
- Add siddurim, machzorim, piyyutim, minhagim and commentaries only with edition-specific rights and attribution.
- Preserve local custom differences rather than normalizing them away.

### Batch 7 — Yeshiva lomdus, history and reference
- Add Ketzot, Netivot, Avnei Miluim, Sha'arei Yosher, Kovetz Shiurim, Birkat Shmuel and other major lomdus collections.
- Add primary historical sources and dictionaries/encyclopedias only when their exact digital editions can be redistributed.

## Source acquisition rules

- Start with Sefaria-Export version metadata and Sefaria's links dataset where the exact licenses allow reuse.
- Use Wikisource and Open Siddur as leads for public-domain and CC BY-SA material; preserve attribution and ShareAlike.
- Use HebrewBooks, Internet Archive, NLI, publisher sites and private collections for discovery and permission requests, not assumed redistribution.
- Maintain an acquisition log with date, URL, edition, license, rights holder, permission status, checksum and reviewer.
- If an exact work is not legally reusable, leave the candidate visible as withheld and seek permission or a different edition.

## Reproducible inventory

After the text build, generate a complete edition-level inventory (including split book parts) with:

`node scripts/research/build-library-inventory.mjs --out-dir=/tmp/iyun-inventory`

CI runs the inventory helper tests and uploads the generated CSV plus summary as the `iyun-library-inventory` artifact. This prevents future reports from silently missing split-book text.

## Import pipeline acceptance gates

For every edition:
1. Source and rights evidence recorded.
2. Text identity and edition metadata retained.
3. Hebrew/English structure parsed without dropping segments.
4. Coverage checked against expected chapters/folios/volumes.
5. References resolve to stable Iyun IDs.
6. Hebrew marks and HTML residue checks pass.
7. Search index, commentary index and offline packs rebuild correctly.
8. Reader rendering and print output tested on desktop/mobile widths.
9. Attribution appears in reader and export.
10. Build, rights-manifest, accessibility and regression tests pass.
11. No unreviewed AI-generated Torah content is presented as source text.
12. Release remains separate from main until CI and owner release gate pass.

## Rollback

Each batch must be isolated in its own branch/PR, with source manifests and checksums. If a build changes existing text, edition attribution, reader references or offline behavior unexpectedly, revert the batch without touching learner notes, bookmarks, Chazarah or classroom data.
