# Local workflow

## 1. Set up a private workspace

Keep actual model assets, source bytes, signed approvals, reviewer packets, evaluation questions and all results outside the Git checkout. Copy the research code to that private workspace if a historical tool expects inputs beside it. The original private checkpoint archives and their checksums remain the source of truth; do not substitute, reconstruct or broadly restore an archive containing uncleared editions.

The tools fail closed if actual inputs are absent. The public tests do not require a private corpus. Never commit a real operator key, raw data, private question bank, model response, review receipt or ranking file.

## 2. Source intake

`python3 -B core/source_intake.py --help`

Use the exact prospective rights queue, source bytes, two separate edition-specific evidence files, a new local operator key and explicit attestation. An unverified candidate or a catalog-level permission is not an activated edition. The individual intake uses 1-based coordinates; earlier pinned checkpoints use 0-based coordinates. They are distinct, and the evidence view preserves this distinction.

`rights/rights_plan.py` proposes metadata candidates only. `corpus/stage_full.py` validates prior local data and refuses network acquisition. Preserve all original exclusion records.

## 3. Leviathan

Run `leviathan/server.py --demo` for a fictional UI. Supply `--checkpoints` and the optional exact `--source-dir` only when the separate authorized archive and individual source bytes are present. The workbench checks source, leaf and quote digests and abstains if the raw bytes cannot be located.

`retrieval/cached/metadata_retrieval.py` works on previously pinned cache metadata; it does not claim retrieval relevance or evidence support. `retrieval/oss/bridge.py` can connect only to specifically configured, already trusted local services. Use the example config, exact binary/model pins and the loopback-only endpoint. No remote or public services should receive private data.

## 4. Model runner

`python3 -B core/local_runner.py --help`

The runner plans paired local comparisons, verifies pinned inputs and explicit source scope, accounts for failures and usage, records each attempt, and seals the signed receipt journal. Use `core/config.example.json` only as a schema. `runtime/oss_runtime.py` emits integration plans and validates structured protocol responses; it does not install or launch a third-party runtime. Install and verify any intended runtime separately with the owner’s authorization before a real run.

The previously observed experimental Qwen results are quarantined. Do not promote them into explanations, score them as expert-verified, or treat a model response as a Torah ruling.

## 5. Review and evaluation

`review/review.py`, `translation/score.py`, `questions/build_draft_bank.py`, and `evaluation/oss/bridge.py` maintain authoring, answer assessment, and citation/retrieval checks as different jobs. Two independent qualified reviewers need to approve and adjudicate gold answers against exact editions. A separate held-out set and independent relevance labels must be sealed before comparison. Neither TREC runs without qrels nor automatically generated COMET assessments are accuracy results.

The review interchange exports model-blinded assessments; inspect the authoring and assessment XML schemas first. Use optional Inspect AI, Pyserini, Label Studio and COMET only on already approved inputs and local installations. No third-party provider receives any private data.

## 6. Historical private tests

The prior snapshot tests in `core/test_evaluation.py`, `rights/test_rights_plan.py`, `questions/test_draft_bank.py`, `retrieval/cached/test_metadata.py`, and `evaluation/oss/test_bridge.py` retain their original exact-checkpoint assumptions. They are separate from the public suite; they require the corresponding owner-controlled files, no substitutions. `CHECKPOINTS` points at the original individually authorized archive directory, not a download service. `IYUN_PRIVATE_DATA` points to the operator-controlled private directory. Historical basename-sensitive inputs (e.g., rights_queue.json, historical-evidence.json, baseline.sha256, archive-pins.json) go beside the corresponding core script only in the private copy. The old exploratory runtime modules may also need older workflow modules that are not included. Do not interpret missing-input checks as real evaluation passes.

The public suite reports its own exact pass counts separately from all earlier observed historical tests.
