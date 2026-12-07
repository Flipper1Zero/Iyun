# How Iyun compares with Sefaria, Mercava and other Talmud tools

Written 2026-12-07. **Limits of this research:** the sandbox could not open sefaria.org, mercava.com or most other product pages (DNS blocked), so everything below comes from web-search summaries of the pages linked at the end. It is self-reported marketing, partly second-hand, and Mercava in particular was only described by one third-party profile. Nothing here was verified by using the products. Treat it as a lead list, and check a competitor yourself before copying anything.

## What the sources say

**Sefaria** (nonprofit, free, open data)

- Open library and API; its data powers more than 100 independent projects, including several AI study tools.
- January 2026: the site was split into three spaces (library, community sheets, developers), with the same features and texts.
- New in 2026: a Library Assistant (AI to find and verify sources), and MCP connectors so outside AI assistants can read the library.
- Learning schedules in the app (Daf Yomi, Mishnah Yomi, Rambam Yomi, 929, weekly portion).
- A "Dictionary of the Talmud" (short definitions in modern Hebrew, English, German) was highlighted in a January 2026 educator newsletter; the Jastrow dictionary is also in the library. A punctuation toggle for Talmud is listed (date unconfirmed).
- Sheets, a community "voices" space, personalization features announced by the new CEO (no details).

**Mercava** (classroom platform, one profile only)

- Interactive texts: Tanakh, Mishnah, Talmud, Midrash, Tefillah.
- Teachers build source sheets, flow charts and assessments, and embed images and video.
- A classroom-management tool lets a teacher see students' screens.
- Positioned as a companion to a printed volume, not a replacement.

**Others** (app store listings and one blog comparison)

- Steinsaltz app: Hebrew and English Talmud with the Steinsaltz commentary, notes and images; paid in-app purchases.
- ArtScroll digital library: the standard commercial English edition (licensed, paid).
- Talmud Bavli Online: an AI "Rabbi AI" answering with sources, with voice chat.
- ChavrutAI: a Talmud reader with an AI chatbot (beta), which hands off to Sefaria for other commentaries.
- Hadran: classes, not an app.

## Where Iyun stands

Already in Iyun: Vilna-style daf with Rashi and Tosafot, per-book layouts, tap-for-translation, shakla v'tarya marking, a four-colour highlighter, phrase notes, side-by-side compare, offline packs, a review ledger that keeps AI-checked and human-approved apart, private groups with live follow, a teacher pointer, questions, assignments with opt-in progress, and dictionary plumbing (no data yet). No account is needed to read.

## Gaps worth considering, in order of value for effort

1. **Learning schedules.** _Correction:_ an earlier version of this note said Iyun had no "today's daf" entry point. It does (the home-page shortcut, calendar built to 2033), and a dedicated `daf-yomi.html` page has now been added (today, the coming week, learned state, a streak, and a 14-day catch-up list). What is still missing against Sefaria is the other cycles (Mishnah Yomi, Rambam, 929): those need calendar data that this environment could not fetch, and the dates should not be typed in from memory.
2. **Dictionary data.** Still blocked on a licensed dump (see `docs/DICTIONARY.md`). This is the biggest content gap against Sefaria. Sefaria's own Dictionary of the Talmud may be a better first source than raw Jastrow, but its licence is unchecked.
3. **Teacher sheets with flow charts and assessments (Mercava).** Iyun has sheets and assignments but no quiz or flow-chart builder. Grading and assessments were explicitly out of scope in the teacher-tools proposal. Decide before building.
4. **A source-checked AI helper.** Several competitors added one in 2025–26. Iyun has an optional `/api/ai` route (needs a key) but nothing that answers only from cited library text. If built, it must show its sources and keep the AI-reviewed versus human-approved distinction. This is a product and cost decision.
5. **Open API / connector for AI assistants.** Sefaria publishes MCP connectors. Iyun's texts are static JSON, so a read-only description of the data layout in the docs would cost little and invite third-party tools.
6. **Screen-viewing classroom control (Mercava).** Not recommended: it conflicts with the opt-in, no-surveillance rule the teacher-tools proposal set.

## Not worth copying

Licensed commentary (ArtScroll, Steinsaltz) cannot be added without a licence; Iyun should keep saying so in `NOTICE.md`.

## Sources

- Sefaria: [help centre on the updated platform](https://help.sefaria.org/hc/en-us/articles/24910480307612-Navigating-the-Updated-Sefaria-Platform), [Sefaria projects powered by the library](https://developers.sefaria.org/docs/powered-by-sefaria), [100+ tools news](https://voices.sefaria.org/sheets/737080), [AI Library Assistant](https://voices.sefaria.org/sheets/719776?lang=bi)
- Mercava: [Jewish Ed Project profile](https://jewishedproject.org/node/1078), [Prizmah listing](https://prizmah.org/knowledge/resource/mercava-app-online-interactive-texts)
- Others: [ChavrutAI review and comparison](https://www.ezrabrand.com/p/chavrutai-talmud-web-app-launch-review), [Steinsaltz Daily Study](https://apps.apple.com/in/app/steinsaltz-daily-study/id1543235117), [Talmud Bavli Online](https://apps.apple.com/us/app/-/id1444594183)
