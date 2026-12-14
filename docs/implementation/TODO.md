# To do

What is left of the master plan, and what each item is waiting for. The tracker (`MASTER-TRACKER.md`) has the detail per spec.

## Can be built next, no outside decision needed

- Dikduk and Aramaic trainer (LRN-03): extend the verb drill past Tanach, needs forms checked by the Hebrew editor first, not written from memory.
- Teaching board: save and reopen several boards (sources are pinned beside the board now).
- Journal (LRN-11): a visual knowledge map (the list of linked texts exists).
- Test preparation (LRN-07): a reviewed key and rubric supplied by the site, needs a reviewer.
- Daily hub (LRN-10): Daf Yomi readings stop on 2027-06-07 because the source (Sefaria calendar) publishes nothing after the current cycle ends, checked live on 2026-12-14, so a refresh does not help. The next cycle starts with Berakhot, to be added from the source when it publishes it, or by a rule the owner approves.
- FND-01 device settings split, FND-02 versioned gateway.
- Reviewer queue page.
- Check the unverified findings in `HANDOFF.md` before fixing any of them.

## Waiting for a checked source

- Rambam, Chitas and Tanya cycles: a schedule source that has been checked.
- Monthly Tehillim: a person who knows the division confirms the table in `tehillim.js`.
- Kashyos and terutzim drills: argument maps that a reviewer has approved.
- Abbreviation expansion beyond the small list.

## Waiting for AI spending to be approved

Decision from the owner: no API key is used for now, so AI stays off and nothing below is started.

- Monthly cap (recommended 25 US dollars) and a check of provider prices.
- Then: research tools RES-02 to RES-08, Golem improvements AI-02 to AI-07, drafts of cards, tests and shiurim (AI-04), per-IP AI limit.

## Waiting for a server or a storage decision

- Live following on the teaching board, TCH-04 passage questions, TCH-05 curriculum and dashboards (lawyer review first, grades flag stays off).
- Iyun Studio (COL-02), collaboration (COL-01, COL-03), media (MED-01 to MED-06): recordings and uploads need storage and privacy decisions.

## Only the owner can do

- Deploy through the manual Deploy workflow (migration 0011 applies then).
- Licensing decisions and permission emails (Sefaria, Dicta and others), not sent by Claude.
- Register reviewers, until then no annotations, punctuation or nikud ship.
- Revoke the old Cloudflare token, upload the social preview picture, lawyer review, real phone testing.
- CODEOWNERS and branch protection settings.

## From the owner's consolidated feedback brief

See `REDESIGN-MAP.md` for each section and what is known. First: light theme, Hebrew amud labels, selection menu and dictionary popup audits, language control, marker-stroke rendering prototype, the tour engine.
