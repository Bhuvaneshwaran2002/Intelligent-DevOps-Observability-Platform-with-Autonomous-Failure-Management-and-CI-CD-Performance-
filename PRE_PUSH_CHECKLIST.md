# Public integration branch checklist

## Review before publication

- Confirm the working directory ends in signal-github-integration and the current branch is phase7-integration. Confirm the original 11 legacy renames are still staged. Do not reset the index.
- Review [security findings](SECURITY_AUDIT_REPORT.md) and manually inspect screenshots, PDF pages, exports, legacy sample identities, links and hashes at full resolution.
- Scan both worktree and staged files. Run the directory scan before installing dependencies in a clean publication copy if possible. Review every finding privately. Never paste raw credentials or unredacted scanner output.
- Resolve every failed or blocked local gate or document remaining risk. Confirm the full 124-case regression, standard Maven verify on an unrestricted host, actionlint, Helm and registry scans. Ensure all reviewed files are present, including hidden files.
- Review the staged diff locally after future staging. A public push starts CI. Require explicit approval before publication.

## Windows PowerShell from the integration root

```powershell
git rev-parse --show-toplevel
git branch --show-current
git diff --cached --name-status
git status --short
git ls-files --others --exclude-standard
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r ml-service/requirements.txt
.\.venv\Scripts\python.exe -m pip check
.\.venv\Scripts\python.exe ci/publication.py
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\scan-publication.ps1
actionlint .github/workflows/check.yml
mvn.cmd -B -ntp -f platform-backend/pom.xml "-Dmaven.repo.local=$HOME\.m2\repository" verify
Push-Location dashboard
try {
  npm.cmd ci --no-audit
  npx.cmd --no-install playwright install chromium
  npm.cmd audit --audit-level=high
} finally { Pop-Location }
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\verify-contracts.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\run-regression.ps1
helm lint infrastructure/helm --namespace observer-demo
helm template lab infrastructure/helm --namespace observer-demo | Out-Null
& "$env:TEMP\signal-security-tools\Scripts\python.exe" -m pip_audit -r ml-service/requirements.txt
git diff --cached --check
```

Run commands individually and check exit codes. Install missing third-party tools from their official distribution channels. Compose validation can use the following process-scoped block. It does not start any services.

```powershell
& {
  $names = 'DB_PASSWORD','JWT_SECRET','ADMIN_PASSWORD'
  $prior = @{}
  try {
    foreach ($key in $names) {
      $prior[$key] = [Environment]::GetEnvironmentVariable($key)
      [Environment]::SetEnvironmentVariable($key, [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N'))
    }
    docker compose -f docker-compose.yml -f ci/compose.json config --quiet
    if ($LASTEXITCODE) { throw 'Compose validation failed' }
  } finally {
    foreach ($key in $prior.Keys) { [Environment]::SetEnvironmentVariable($key,$prior[$key]) }
  }
}
```

## Proposed first commit scope

Keep all staged legacy moves. Include .gitignore, .gitattributes, .env.example, .github/workflows/check.yml, ci/, docker-compose.yml, dashboard/, platform-backend/, ml-service/, infrastructure/, scripts/, tests/, root project documentation and reviewed public docs/ evidence. Include the three context-specific .dockerignore files, lockfile, POM, Helm templates, source tests, workflow helper scripts and byte-preserved experiment bundle. Check that reviewed indexed content matches the intended worktree. No staging or publishing command is included here.

Exclude every actual environment file, tokens, credential stores, private keys, browser state, local database files, model binaries, research-local/, trial-data/, generated reports, .verify/, ci-results/, ci-failures/, node_modules/, dist/, target/, virtual environments, backups, caches and logs. Do not force-add ignored data. If sensitive evidence is discovered, keep it out of publication and record any affected hash or test dependency before proceeding.
