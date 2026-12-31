# Asking a model on the same computer

`POST /api/golem/local` on the Node server sends a question and exact pieces of the bundled Berakhot text to a model on the same computer. It is off by default. The live Worker does not have it. No real model has been tried.

## Turning it on for a test

All three settings are needed. The route answers 404 without them, in production, with a built site, when the server listens on another address, and to anyone but the tester.

| Setting | Value |
|---|---|
| `IYUN_GOLEM_LOCAL` | `1` |
| `IYUN_GOLEM_LOCAL_URL` | an `http://127.0.0.1:port/path` or `http://[::1]:port/path` address, nothing else |
| `IYUN_GOLEM_LOCAL_TESTER_ID` | the account id of the one tester |

## The request

`{ "consent": true, "question": "...", "places": [{ "daf": "3a", "field": "gemara", "start": 0, "end": 60 }] }`

The places are the ones the exact search on the reference page returns. The browser never sends the words. The server reads them from `daf-data.js` after checking its hash. Up to 6 places, 1,500 characters each, cut between words.

## What the model gets and returns

It gets `{ version, question, evidence: [{ id, place, text }], rules }`, and nothing about the reader. It returns `{ "abstain": true }` or `{ "parts": [{ "text": "...", "cites": [{ "id": "E1", "quote": "..." }] }] }`. A model with another format needs a small adapter on the same computer.

## When an answer is refused

The whole answer is refused if one part has no source, quotes words that are not in the piece it names, has Hebrew that is not in a cited piece, or names a page or link that was not supplied. The reply is then `{ "status": "abstain", "reason": "..." }`. The same happens when the model is silent for 30 seconds, sends a redirect or sends more than 64 KB.

This proves the quotations, not the explanation. An explanation can still be wrong, so each answer carries a label that it is computer-generated and not reviewed.

Nothing is stored or logged. One tester can ask 30 questions an hour.
