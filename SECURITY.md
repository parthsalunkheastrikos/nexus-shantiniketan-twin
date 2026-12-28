# Security

## Reporting a vulnerability

Please do not open a public issue. Use GitHub's private reporting
(**Security → Report a vulnerability** on this repository) and include steps to reproduce.
You should get a reply within a week.

## What this repo does to stay safe

- Every push and PR runs secret scanning (gitleaks), dependency vulnerability scanning
  (osv-scanner), static analysis (semgrep) and workflow auditing (zizmor). Public repos also run CodeQL.
- Dependabot proposes dependency updates weekly, after a cooldown period.
- Secrets live in the hosting platform's environment settings (e.g. Vercel, GitHub Actions secrets),
  never in the repository. `.env.example` lists the variable names only.
