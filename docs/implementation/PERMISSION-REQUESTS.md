# Permission-request drafts (NOT SENT - the owner must authorize each one)

Principles: ask for the exact license of each named text/version and for the specific use; never imply permission was granted; keep personal details out (sign with the project's public contact only). Attach the book/edition list generated from `texts/rights-manifest.json` (`node scripts/build/build-rights-manifest.mjs`, books with `he.class === 'unknown'`).

## 1. Sefaria (covers about 150 of the 196 books)
To: Sefaria support (address unconfirmed; the help center page returned 403 to research, so find it on sefaria.org/contact).
> Subject: License question for specific Sefaria-Export texts (open-source study site)
>
> We run Iyun, a free, open-source Torah study site (code GPL-3.0). We build part of our library from Sefaria-Export, whose LICENSE.md says each text is licensed separately. For the attached list of versions (title, versionTitle, source URL), the `license` field is empty or `unknown`. Could you tell us, for each: (a) the license that applies to the digital text, and (b) if none is recorded, whether we may display it publicly with attribution, and in what form you would like to be credited?
> We will not publish any of these texts until we have your answer, and we will remove them on request. We would also like to confirm that the links dataset (`links` CSV) may be used for pointer-only "related sources" (citation, citation, type, no text) and which license applies to it, since the dataset card and your per-text licensing appear to differ.

## 2. Dicta (nikud alternate edition)
To: contact listed on the Dicta project page / GitHub org Dicta-Israel-Center-for-Text-Analysis.
> Subject: Reuse of the vocalized Bavli (Talmud-Bavli-with-Nikud) in an open-source study site
>
> The repository README says "CC BY-SA" without a version. Which version (3.0 or 4.0) applies, which exact attribution text do you require, and may we show your vocalization as a clearly labelled alternate edition, aligned word by word to our Vilna-based text, with the vocalization kept as a separate data layer under CC BY-SA while our application code stays GPL-3.0? We would link to your project and show your name wherever the vocalization appears. We have only measured alignment locally and distribute nothing from your repository.

## 3. Wikisource (CC BY-SA data layer, 11 books)
No request needed for the license itself (CC BY-SA 4.0 per Wikisource's copyright page); the open questions are internal: attribution page per work and keeping the layer separately licensed (see section "CC BY-SA data layer" below).

## 4. Mechon Mamre, Daat, Eretz Hemdah, Kehot, Torat Emet (one short template)
> Subject: Permission to display [title] on a free open-source Torah site
> Our site Iyun (free, no ads, code GPL-3.0) would like to display [title] from [site/edition] with attribution and a link to your site. Please tell us whether this is permitted, under what license or conditions, and the attribution you want. Until you reply we will not publish it.
Notes: Mechon Mamre's stated terms forbid publication on a website without written permission; Daat's terms were not found; Eretz Hemdah and Kehot publish modern copyrighted works. Alternatives (public-domain editions) are listed in LICENSING-UNKNOWN-EDITIONS.md.

## CC BY-SA data layer alongside the GPL application (owner is open to it)
What must be established before shipping any CC BY-SA data (Wikisource texts, Dicta vocalization):
- **Compatibility:** CC BY-SA 4.0 data may sit next to GPL-3.0 code if the data is kept as a separate, separately licensed work (a `data-licenses` notice, own directory, own LICENSE). CC BY-SA 4.0 is one-way compatible with GPL-3.0 for adaptations; CC BY-SA 3.0 is not, so Dicta's version matters (question 2).
- **Attribution:** per-work credit text, shown where the text appears and in copy/share output; the rights manifest already stores edition + license per shipped book.
- **Redistribution:** any adaptation of the data (e.g. realigned vocalization) must stay CC BY-SA; the offline packs and exports that include it must carry the notice.
- Counsel review is advisable before the first release; this note is not legal advice.
