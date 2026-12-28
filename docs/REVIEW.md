# Reviewing Shakla v'Tarya drafts

Every daf starts as a machine-assisted draft. A draft only becomes reviewed when a named person signs it off, and an AI check never counts as a review (however it was done). The states are

| State       | Meaning                                                              |
| ----------- | -------------------------------------------------------------------- |
| reviewed    | a named person checked every range against the Hebrew and signed off |
| AI-checked  | an AI checked it and agreed, still waiting on a person |
| AI flagged  | an AI checked it and listed problems, waiting on a person            |
| draft       | nobody has checked it                                                |
| not drafted | no markup yet                                                        |

The Hebrew text is never edited by any of this. Only the status fields of an annotation change, and every step is written to `annotations/review-ledger.json` (append only), so a review can always be traced and undone.

## The queue

`review.html` lists the dapim waiting on a person in the order of `annotations/review-priority.json` (Berakhot first, then Shabbat 2a to 20b, edit the file to change it). The site doesn't track readers so there is no usage data to sort by, the list is picked by hand. Run `npm run build:review-index` after any change to rebuild `annotations/index.json` and `annotations/review-state.json`.

## Recording a machine-assisted check

1. get the daf's draft + Hebrew: `node scripts/editorial/annotation-view.mjs` (or open it on `review.html?tractate=Yoma&daf=77a`)
2. have the AI check each range against the Hebrew and write a result file

```json
{
  "kind": "ai-check",
  "tractate": "Yoma",
  "daf": "77a",
  "actor": "AI check",
  "verdict": "agrees",
  "issues": [],
  "note": ""
}
```

with `"verdict": "issues"` the file lists each problem as `{ "range": 3, "problem": "role" | "boundary" | "explanation", "note": "...", "proposedCat": "attack", "proposedEn": "..." }`

3. record it: `npm run annotations:record -- check.json`

That only writes to the ledger. The daf stays a draft (the reader says "AI-checked, awaiting a person"). A check is tied to the draft's version and Hebrew hash, so if the draft changes afterwards the check stops showing until it is redone.

## Signing off (a person)

Open the daf on `review.html?tractate=...&daf=...`, mark every range Correct or Problem, then

- All correct: download the sign-off file. A registered human reviewer signs their own checked record with `npm run annotations:signoff -- file.json --key /path/to/private-key.pem`. The public key must be registered in `annotations/reviewers.json`; keep the private key outside the repository. Unsigned records are not eligible for the reviewed publication path (`annotations/published.json`). Separately, the public build ships the unsigned drafts in a clearly labelled **unreviewed channel** (`annotations/unreviewed/`, shown as "Draft · not reviewed"); set `IYUN_UNREVIEWED_ANNOTATIONS=0` when building to turn that channel off. A draft is never marked reviewed by being in that channel. A daf ships only after two different registered reviewers have each signed the same version with their own keys: the second reviewer checks the daf independently and runs the same command on the already signed record, which adds their sign-off under `approvals` without changing what was approved. One signature, the same person twice, or two names on one key never ship.
- any problem -> download the problem report, a maintainer runs `npm run annotations:record -- file.json` (kind `human-issues`) and fixes the draft

## Undoing a review

`npm run annotations:revoke -- revoke.json` with `{"tractate":"Yoma","daf":"77a","actor":"Name","reason":"why"}` puts the daf back to draft. The old reviewer and the sign-off event stay in the ledger.

Test it with `npm run test:review`.

## Checking library translations

Open **Library translations → Check a translation** on the same review page. The
title list comes from the current reader index. The rights manifest identifies
English editions and withheld English. Missing manifest entries remain unknown.
A title with English metadata can still have untranslated or misaligned lines.

Select the actual edition and section by choosing a title and checking the displayed
credits. Compare lines in context, including each side of a gap. Download individual
issue reports before changing sections. Nothing is uploaded, saved to an account,
or signed off. The gap filter preserves open forms within the current section.

A library-translation-issue file identifies a one-based line in the reader's
section pairs. Before using a report, confirm the title, section and editions,
then compare pairSha256 against SHA-256 of UTF-8 JSON.stringify([he, en]) for that
exact pair. Hold stale or ambiguous reports for rechecking. Reports contain a
user note, so avoid private information or copying restricted text. They are
separate from the Bavli annotation ledger and cannot grant publication approval.
