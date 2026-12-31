# Asking a model on the same computer

`POST /api/golem/local` on the Node server sends a question and exact pieces of the Gemara, Rashi and Tosafot to a model on the same computer. It is off by default. The live Worker does not have it. No real model has been tried.

## Turning it on for a test

All three settings are needed. The route answers 404 without them, in production, with a built site, when the server listens on another address, and to anyone but the tester.

| Setting | Value |
|---|---|
| `IYUN_GOLEM_LOCAL` | `1` |
| `IYUN_GOLEM_LOCAL_URL` | an `http://127.0.0.1:port/path` or `http://[::1]:port/path` address, nothing else |
| `IYUN_GOLEM_LOCAL_TESTER_ID` | the account id of the one tester |

## The request

`{ "consent": true, "question": "...", "places": [{ "daf": "3a", "field": "gemara", "start": 0, "end": 60 }] }`

The places are the ones the exact search on the reference page returns. The browser never sends the words. The server reads them itself, for Berakhot from `daf-data.js` after checking its hash.

A place in another tractate names it, `"tractate": "Bava Batra"`, with the title the library uses. Those words come from `texts/daf` of the built library, the file the reader opens. That file is built and not pinned, so its hash is not checked. Without a built library, only Berakhot works. On Bava Batra from 29b on, and on Pesachim 121b, the commentary beside the Gemara is Rashbam, and the place says Rashbam. Other columns keep the name they are printed under, also where the author is doubted, as on Nedarim and Nazir.

Up to 6 places, 1,500 characters each, cut between words.

## What the model gets and returns

It gets `{ version, question, evidence: [{ id, place, text }], rules }`, and nothing about the reader. It returns `{ "abstain": true }` or `{ "parts": [{ "text": "...", "cites": [{ "id": "E1", "quote": "..." }] }] }`. A model with another format needs a small adapter on the same computer.

## When an answer is refused

The whole answer is refused if one part has no source, quotes words that are not in the piece it names, has Hebrew that is not in a cited piece, or has a link, a page of another work, or a number that isn't a cited page. A page named with a tractate has to be cited from that tractate. An unusual spelling or an abbreviation of a tractate ("B.M.") is not recognized, and a common word that is also a tractate can refuse a true answer. An answer that says Rashi when it cites only pages where Rashbam stands in his place is refused too. Small counts ("three words", "3 words") and list numbers are fine. A book named without a page is not caught. The reply is then `{ "status": "abstain", "reason": "..." }`. The same happens when the model is silent for 30 seconds, sends a redirect or sends more than 64 KB.

This proves the quotations, not the explanation. An explanation can still be wrong, so each answer carries a label that it is computer-generated and not reviewed.

Nothing is stored or logged. One tester can ask 30 questions an hour.

## Measuring a model

`IYUN_GOLEM_LOCAL_URL=http://127.0.0.1:8080/answer node scripts/research/golem-eval.mjs --count=100 --seed=1`

It asks questions cut from the bundled Berakhot text only, so the right answer is known without anyone's judgment. The same seed always asks the same questions.

| Kind | What is asked | Right |
|---|---|---|
| `find` | where five words stand, and the three that follow | the whole quote, only from its own piece |
| `layer` | the same, ending with the word Gemara, Rashi or Tosafot | the right name too |
| `page` | what a supplied page says after the words | the whole quote |
| `wrong-page` | what a page says that was not supplied | no answer |
| `missing` | words that are in none of the pieces | no answer |

Half of the questions can only be answered with silence. A model passes with 95 of 100, at least 100 questions, and no made-up quotation, page or number. One of those fails it, also when the site would have hidden the answer. The command ends with 0 for a pass, 1 for a fail and 2 when it could not run.

This measures exact sources and silence only. It says nothing about explanations, translation, reasoning or who said what in an argument. Those need questions and answers from qualified people, which don't exist yet. No real model has been measured.
