# IyunBench and Leviathan by Iyun

Local engineering workspace for an independent Torah benchmark and source-grounded study assistant. This is not the production Iyun reader, a model leaderboard, or an approved Torah answer bank.

## Run locally

Python 3.11+ on a trusted Unix-like machine. The public regression suite uses the standard library and fictional data; no packages or external models are downloaded or run. The optional cached vector experiments require locally installed NumPy, and older experimental model code also used SciPy. Independent review requires qualified human reviewers.

From the repository root:

```sh
python3 -B tools/iyunbench/run_checks.py
python3 -B tools/iyunbench/leviathan/server.py --demo
```

Open http://127.0.0.1:8188. The demo uses an invented notebook passage and a loopback-only HTTP server; it does not provide Torah answers. For a static demonstration, open `leviathan/Leviathan-Offline-Preview.html`.

## Layout

| Directory | Purpose |
| --- | --- |
| `core/` | Exact-edition intake, local comparison runner, signed receipt journal, archive evidence and diagnostic dashboard |
| `leviathan/` | Standalone source navigator, exact-coordinate lookup and abstention, citation candidate selection |
| `runtime/` | Optional llama.cpp and vLLM launch and protocol verification plans; no executables included |
| `retrieval/oss/` | Local BGE-M3, reranker, Qdrant and citation-candidate interchange |
| `retrieval/cached/` | Local metadata/vector-cache validation, distinct-leaf retrieval and adjacent context |
| `retrieval/portable/` | Normalization and local exact-source index checks |
| `evaluation/oss/` | Inspect AI replay interchange, Pyserini run export, blind authoring/assessment XML, advisory-only COMET |
| `review/` and `translation/` | Independent reviewer workflow, split planning and severity-aware translation scoring |
| `rights/` and `corpus/` | Exact edition metadata, licensing gates, local manifest and index validation; broad network staging disabled |
| `questions/` | Private question authoring and independent review preparation, no question/answer dataset included |
| `historical/` | Earlier research code retained for provenance, not a supported runtime; requires original private checkpoint inputs and missing historical modules |

The current public entry points are the workbench and individual component commands. Run each command with `--help` to inspect its arguments. Start with the fictional demonstration. See [OPERATIONS.md](OPERATIONS.md) for the private workflow and [STATUS.md](STATUS.md) for measured evidence and remaining gates.

## Safety and integrity

- Source identity is an exact edition, digest, coordinate and span. A normalized search string or model citation is not the source itself.
- No release, training, remote transfer, paid inference, or automatic source activation is enabled. Do not supply raw material without an independently established license and exact edition record.
- The production reader, Worker, service worker, API flags, and deploy workflows are untouched. Do not copy these files into the production site's assets.
- No private questions, draft answers, annotation gold, raw Torah editions, source manifests, vectors, output logs, model weights, keys, or reviewer identities belong in Git. Use an owner-controlled private workspace outside the checkout.
- No software pass count, candidate citation, operator signature, or machine-generated assessment is a rabbinic sign-off.

Iyun project code is GPL-3.0-or-later. Third-party tools are optional and separately licensed; no third-party executable code or model weights are bundled. Verify licenses for exact data and model revisions before use.
