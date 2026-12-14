# Git history audit

Run `python3 scripts/maintenance/history-audit.py` from a complete Git checkout. A shallow checkout or missing reachable object fails rather than giving a clean result. The dedicated History audit workflow runs when the scanner changes or when a maintainer starts it manually; it fetches current remote branches and tags before scanning. No deploy or repository deletion is involved.

The scanner reads raw local Git object contents (including binary blobs, commit and tag messages, tree names and locally retained unreachable objects). It scans for common credential formats and prints only counts by object type and pattern category. Candidates are not proof of real secrets; rotate any verified exposed credential before considering history cleanup. Do not paste matched values or object IDs into a public issue or CI log.

For local investigation only, `--report /path/outside/repo/audit.json` writes a new private file with object IDs and categories, never matched values. Do not upload the report.

This is a pattern scan, not proof that the repository contains no sensitive information. Git LFS payloads, external submodule histories, archived or encoded content and remote objects no longer available to fetch are outside its scope. Review public authorship and personal information separately. No history rewrite is authorized by this audit.
