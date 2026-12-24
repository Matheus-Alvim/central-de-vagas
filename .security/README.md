# Security verification
Run from the repository root:
- `python3 -m unittest discover -s .security`
- `python3 .security/check.py`
- Existing functional tests and dependency audits, where applicable.
The scan is a heuristic check of tracked and unignored files, not proof that every secret is absent.
Do not commit .env, private keys, session tokens, or live user data. Put secrets in the deployment environment.
Use full-history scans locally and rotate any exposed credential. Never print actual credential values.
The workflow uses read-only repository permissions. Public repository: checks run on pushes and pull requests.
