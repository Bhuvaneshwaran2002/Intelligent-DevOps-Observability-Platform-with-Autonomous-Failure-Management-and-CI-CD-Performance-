# Public repository audit | Phase 7.5.3

## Scope and verdict

Worktree signal-github-integration, branch phase7-integration, starting HEAD and origin/main dd9fcd4. The existing index contains 11 exact renames to legacy/grafana-dashboard/. The original inventory included those 11 tracked entries and 188 untracked files. The final inventory contains 214 candidates including this report. No private environment file from the original application was read. No remote credentials were requested or printed.

**No confirmed live credential was identified by the available checks. Public release approval remains pending.** The agent could not run Gitleaks, actionlint, Helm, Docker, pip-audit or Trivy locally. npm audit failed to retrieve advisories. The operator's earlier audit result applies to that earlier environment. Package installation and pip check do not establish vulnerability clearance.

## Method

- Enumerated indexed paths and untracked nonignored paths with Git. Compared the staged legacy blobs to working copies, checked staged whitespace and retained all renames. The [offline scanner](ci/publication.py) inspects separate index and disk content and reports rule names and locations only. It checks common private files, PEM keys, cloud and provider formats, JWTs, authorization values, credential-bearing URLs, assignments and personal profiles. Additional review covered high-entropy strings, environment access, identity fields, private addresses, passwords, browser state and examples. This is an explicit fallback, not a replacement for [Gitleaks](https://github.com/gitleaks/gitleaks).
- Reviewed the JSON, CSV, Markdown, YAML, source, scripts, workflow, SQL, Postman collection, manifests, lockfiles and legacy dashboard sources. Verified all five pinned SHA-256 values in both evidence directories and equality before and after Git clean filters. No evidence file was edited or excluded.
- Windows OCR processed 30 Signal captures and one staged legacy preview. Six Settings images matched token or secret terminology. The related interface contains credential guidance. No actual credential was identified. Inspected image metadata field names and extracted text and metadata keys from the three-page experimental PDF. The legacy preview has JPEG metadata despite its PNG extension. OCR and text extraction can miss small text, raster content and hidden metadata. A full-resolution human review remains required.

## Findings by class

| Class | Finding and treatment |
|---|---|
| 1. Confirmed secret | None detected. No rotation or live credential change performed. |
| 2. Environment reference | .env.example leaves credential fields empty. docker-compose.yml and platform-backend/src/main/resources/application.yml use runtime references. scripts/experiments/http_trial.py, scripts/generate-normal-traffic.ps1, scripts/verify-host.ps1, scripts/verify-live.ps1, tests/load.js, tests/observations.py and tests/telemetry.py obtain local configuration or use runtime authentication responses. No literal administrator credential was identified. |
| 3. Safe placeholder | Blank environment fields, loopback routes, invalid authentication test input and disabled recovery defaults are intentional. |
| 4. Isolated test credential | tests/schema.ps1 generates a temporary database password. tests/verify-contracts.ps1 now generates a random offline fixture value. Browser fixtures use mock-only responses. tests/api.py creates random temporary credentials. |
| 5. Documentation example | SETUP_GUIDE.md contains runtime variable examples. Documentation about HTTP authorization caused an initial keyword match. The text was clarified. |
| 6. Personal information requiring review | Removed five absolute profile paths across SETUP_GUIDE.md, DEPLOYMENT_GUIDE.md, LIVE_INTEGRATION_REPORT.md and TEST_REPORT.md. Other machine-specific paths now use environment variables or relative commands. The named public GitHub owner is intentional. The legacy UI includes a simulated contact and private-address examples in mock logs. Review their public presentation before release. |
| 7. False positive | Mock dashboard telemetry, generated IDs, checksum strings, dependency integrity data, action commit IDs, loopback hosts and service DNS names are not authentication material. |
| 8. Unable to inspect fully | Full repository history, concealed binary content, pixel-level screenshot review, authenticated registries, actual Docker contexts, hosted runner behavior and current external vulnerability databases remain unverified. |

## Corrections

- Added .gitattributes protections against line-ending changes. All five original CSV/JSON evidence hashes would have changed under CRLF normalization. Both copies now bypass text conversion.
- Expanded .gitignore for backup files, signing formats, database files, profiles, HAR, sessions, test reports and caches. Retained .env.example and required manifests.
- Applied default-deny .dockerignore rules at the only three Compose build roots. Java admits the POM and src, ML admits requirements, app and the validated bundle, and dashboard admits its build sources and lockfile. Each context excludes local and generated content. Root Git metadata is outside these contexts. Validation here was static. No image was rebuilt.
- Replaced the incomplete workflow with [Signal CI Pipeline](CI_CD_PIPELINE.md), scoped permissions, SHA-pinned actions, anonymous reports, guarded disposable credentials, bounded checks and runner-local cleanup. Deployment access is unnecessary.
- GitHub metrics require separate deployment evidence. Disabled or incomplete integration must not be presented as observed operational performance.

## Publication decision

Follow [PRE_PUSH_CHECKLIST.md](PRE_PUSH_CHECKLIST.md). A hosted scanner only runs after publication, so run a trusted redacted filesystem scan and resolve concerns before the first public push. If sensitive evidence is identified, quarantine it, document affected dependencies and retain the original privately. Never silently rewrite or rehash a research dataset.
