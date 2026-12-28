# Phase 7.2 security remediation, 22 December 2026

**BLOCKED for public release.** The checked branch is phase7-integration at dd9fcd4. No integration commit, hosted workflow, deployment, recovery, experiment or model change occurred. No finding was suppressed.

## Evidence and decision

| Check | Windows baseline on 21 December | This worktree after edits |
|---|---|---|
| Regression | PASS 113/113 | FAIL exit 1. 74 passed, zero failed cases, Java compilation could not resolve the parent. The 40 Java cases are BLOCKED. |
| Maven | PASS verify | PASS original tree and effective POM via help plugin 3.5.2. BLOCKED updated tree, effective POM and verify. Maven Central DNS failed and 3.5.16 was absent offline. |
| Trivy filesystem | FAIL 34 HIGH and 12 CRITICAL on the POM | BLOCKED worktree, publication and legacy scans. WinGet executable access denied. No measured after count. |
| pip-audit | FAIL eight distinct advisories | BLOCKED audit 2.10.1 could not bootstrap pip. Installed-path retry failed with Windows socket error 10013. |
| Python dependencies | PASS pip check | PASS cached wheels, pip check and 30 tests. The test client emitted an httpx deprecation warning. |
| npm | PASS zero vulnerabilities | PASS isolated offline npm ci with lifecycle scripts disabled, 147 packages. BLOCKED registry audit, bulk endpoint inaccessible. |
| Gitleaks | FAIL six generic-api-key hits outside publication | BLOCKED executable access denied. PASS fallback publication checks. Zero confirmed secrets in reviewed files. |
| Actionlint and Helm | PASS | BLOCKED installed tool paths inaccessible. PASS SnakeYAML duplicate-key check, nine job timeouts, immutable action pins and bash syntax for 28 extracted steps and ci/compose.sh. |
| Compose, hosted jobs and image scanning | Separate from prior host tests | NOT EXECUTED. Docker CLI unavailable here. No live service access or remote changes. |

The integration worktree's 40 Java tests passed against the **old** POM during this review. One Chromium launch timed out in that preliminary run. Two later browser runs passed unchanged. The new test initially compared distinct request timestamps as equal. It now validates UTC on each and compares all other fields. See [test results](TEST_REPORT.md).

## Dependency choices

| Component | Before | Requested after |
|---|---|---|
| Java / Boot | 21 / 3.5.4 | 21 / 3.5.16 |
| Cloud / Gateway WebMVC | direct 4.3.0 | 2025.0.3 BOM / 4.3.5 |
| Spring Framework / Security | 6.2.9 / 6.5.2 | 6.2.19 / 6.5.11 via Boot |
| Spring Data Commons / Micrometer | 3.5.2 / 1.15.2 | 3.5.13 / 1.15.12 via Boot |
| Tomcat / Jackson BOM | 10.1.43 / 2.19.2 | 10.1.63 / 2.21.7 |
| PostgreSQL driver / BC provider | 42.7.7 / 1.80 | 42.7.12 / 1.85 |
| Springdoc / AssertJ test library | 2.8.9 / 3.27.3 | 2.8.9 / 3.27.7 |
| FastAPI / Starlette | 0.115.12 / 0.46.2 | 0.168.4 / 1.11.2 |
| pytest / httpx | 8.3.5 / 0.28.1 | 9.2.0 / 0.28.1 test only |
| New explicit support pins | undeclared | annotated-doc 0.0.7, opentelemetry-api 1.46.2, Pygments 2.21.0 (test) |

Java versions are targets pending resolution. [Boot 3.5.16](https://spring.io/blog/2026/06/25/spring-boot-3-5-16-available-now/) ended OSS support. [Cloud 2025.0.3](https://spring.io/blog/2026/06/11/spring-cloud-2025-0-3-aka-northfields-has-been-released/) aligns Gateway with that line. [Springdoc's compatibility matrix](https://springdoc.org/v2/faq.html) supports 2.8.x. No direct finding justified changing it.

[Boot management](https://docs.spring.io/spring-boot/3.5/appendix/dependency-versions/coordinates.html) would leave Tomcat at 10.1.55, Jackson at 2.21.4 and pgJDBC at 42.7.11. The findings below require newer patches. Use family properties for [Tomcat](https://tomcat.apache.org/security-10.html), [Jackson](https://github.com/FasterXML/jackson/wiki/Jackson-Release-2.21.7) and [pgJDBC](https://jdbc.postgresql.org/download/). Cloud starter pulled the only BC artifact. Its [1.85 release](https://www.bouncycastle.org/resources/new-release-bouncy-castle-java-1-85/) is managed directly. No Spring 7 jars were mixed into Boot 3.

FastAPI's old Starlette cap below 0.47 prevented remediation. The 0.168.4 wheel requires Starlette >=1.6.0. Python 3.12 installed both versions together. [Starlette 1.11.2](https://github.com/Kludex/starlette/releases/tag/1.11.2) and [pytest 9.2.0](https://pypi.org/project/pytest/9.2.0/) exceed the cached advisory fixes below. No new pip-audit clearance is implied. Runtime and tests share one pinned runtime manifest. Indirect dependencies are still resolver-selected. NumPy 2.2.5, pandas 2.2.3, scikit-learn 1.6.1 and joblib 1.5.0 are unchanged. No active model was loaded or written for the new test.

## Open Spring risks

- [CVE-2026-47884](https://spring.io/security/cve-2026-47884/) and [CVE-2026-47890](https://spring.io/security/cve-2026-47890/) still include spring-webmvc 6.2.19. GHSA database severity is CRITICAL for each. Spring rates these MEDIUM and LOW respectively. Fixes are 6.2.20 under enterprise support or 7.0.9 on a different framework line.
- [CVE-2026-59487](https://spring.io/security/cve-2026-59487/) is a separate MEDIUM vendor advisory covering Gateway 4.3.5. Fixes include enterprise 4.3.8 or OSS 5.0.6. Source search found no XsltView, SSE fragments or response body rewrite implementation. This limits evidence of exposure and does not clear any finding.
- No enterprise repository is configured. A supported OSS migration needs separate validation of Boot 4, the matching Cloud train, Spring Security 7, MVC routing, servlet APIs, Jackson serialization, Springdoc, persistence, tracing and recovery guards. Do not deploy this intermediate dependency set on the basis of version comparisons.

## Advisory inventory

The 21 December cached Trivy database was read locally, matching GitHub advisory version ranges against the original resolved tree and Python versions. The 34 HIGH and 12 CRITICAL runtime matches agree in aggregate with the supplied result. AssertJ adds one test-only HIGH. No original per-ID host export was supplied. These are independently reconstructed matches, **not** a Trivy or pip-audit run. Each Java entry awaits Maven resolution and rescanning. Python entries await registry access for pip-audit. Fixes are database releases across branches, not instructions to downgrade or change major versions.

| Dependency | Original | Advisory | Severity | Fix versions |
|---|---|---|---|---|
| jackson-core | 2.19.2 | CVE-2026-68494 | HIGH | 2.18.8, 2.21.4 |
| jackson-core | 2.19.2 | CVE-2026-89407 | HIGH | 2.18.11, 2.21.7, 2.22.3 |
| jackson-core | 2.19.2 | CVE-2026-89425 | HIGH | 2.21.7, 2.22.3, 2.18.11 |
| jackson-databind | 2.19.2 | CVE-2026-54512 | HIGH | 2.18.8, 3.1.4, 2.21.4 |
| jackson-databind | 2.19.2 | CVE-2026-54513 | HIGH | 2.18.8, 2.21.4, 3.1.4 |
| jackson-databind | 2.19.2 | CVE-2026-68497 | HIGH | 2.18.10, 2.21.6, 2.22.2 |
| jackson-databind | 2.19.2 | CVE-2026-91776 | HIGH | 2.18.11, 2.21.7, 2.22.3 |
| jackson-databind | 2.19.2 | CVE-2026-91777 | HIGH | 2.21.7, 2.18.11, 2.22.3 |
| micrometer-core | 1.15.2 | CVE-2026-40983 | HIGH | 1.16.6, 1.15.12 |
| micrometer-core | 1.15.2 | CVE-2026-40984 | HIGH | 1.16.6, 1.15.12 |
| tomcat-embed-core | 10.1.43 | CVE-2025-48989 | HIGH | 11.0.10, 10.1.44, 9.0.108 |
| tomcat-embed-core | 10.1.43 | CVE-2025-55752 | HIGH | 11.0.11, 10.1.45, 9.0.109 |
| tomcat-embed-core | 10.1.43 | CVE-2026-24734 | HIGH | 11.0.18, 10.1.52, 9.0.115 |
| tomcat-embed-core | 10.1.43 | CVE-2026-24880 | HIGH | 9.0.116, 10.1.52, 11.0.20 |
| tomcat-embed-core | 10.1.43 | CVE-2026-34483 | HIGH | 9.0.116, 10.1.54, 11.0.21 |
| tomcat-embed-core | 10.1.43 | CVE-2026-34487 | HIGH | 9.0.117, 10.1.54, 11.0.21 |
| tomcat-embed-core | 10.1.43 | CVE-2026-41284 | HIGH | 9.0.118, 10.1.55, 11.0.22 |
| tomcat-embed-core | 10.1.43 | CVE-2026-41293 | CRITICAL | 9.0.118, 10.1.55, 11.0.22 |
| tomcat-embed-core | 10.1.43 | CVE-2026-42498 | HIGH | 9.0.118, 10.1.55, 11.0.22 |
| tomcat-embed-core | 10.1.43 | CVE-2026-43512 | CRITICAL | 9.0.118, 10.1.55, 11.0.22 |
| tomcat-embed-core | 10.1.43 | CVE-2026-43513 | HIGH | 9.0.118, 10.1.55, 11.0.22 |
| tomcat-embed-core | 10.1.43 | CVE-2026-43515 | CRITICAL | 9.0.118, 10.1.55, 11.0.22 |
| tomcat-embed-core | 10.1.43 | CVE-2026-53404 | HIGH | 11.0.23, 10.1.56, 9.0.119 |
| tomcat-embed-core | 10.1.43 | CVE-2026-55276 | CRITICAL | 11.0.23, 10.1.56, 9.0.119 |
| tomcat-embed-core | 10.1.43 | CVE-2026-65182 | CRITICAL | 11.0.25, 10.1.58, 9.0.121 |
| tomcat-embed-core | 10.1.43 | CVE-2026-65905 | CRITICAL | 11.0.25, 10.1.58, 9.0.121 |
| tomcat-embed-core | 10.1.43 | CVE-2026-68525 | CRITICAL | 11.0.25, 10.1.58, 9.0.121 |
| assertj-core | 3.27.3 | CVE-2026-24400 | HIGH | 3.27.7 |
| bcprov-jdk18on | 1.80 | CVE-2025-14813 | CRITICAL | 1.80.2, 1.81.1, 1.84 |
| bcprov-jdk18on | 1.80 | CVE-2026-13506 | HIGH | 1.85 |
| bcprov-jdk18on | 1.80 | CVE-2026-5598 | HIGH | 1.84, 1.84, 1.80.2 |
| bcprov-jdk18on | 1.80 | CVE-2026-8763 | CRITICAL | 1.85 |
| postgresql | 42.7.7 | CVE-2026-42198 | HIGH | 42.7.11 |
| postgresql | 42.7.7 | CVE-2026-54291 | HIGH | 42.7.12 |
| spring-boot | 3.5.4 | CVE-2026-40973 | HIGH | 4.0.6, 3.5.14 |
| spring-boot-starter-actuator | 3.5.4 | CVE-2026-22731 | HIGH | 3.5.12, 4.0.4 |
| spring-boot-starter-actuator | 3.5.4 | CVE-2026-22733 | HIGH | 4.0.4, 3.5.12 |
| spring-data-commons | 3.5.2 | CVE-2026-41695 | HIGH | 4.0.6, 3.5.12 |
| spring-data-commons | 3.5.2 | CVE-2026-41716 | HIGH | 4.0.6, 3.5.12 |
| spring-security-core | 6.5.2 | CVE-2025-41248 | HIGH | 6.4.10, 6.5.4 |
| spring-security-web | 6.5.2 | CVE-2026-22732 | CRITICAL | 6.5.9, 7.0.4 |
| spring-core | 6.2.9 | CVE-2025-41249 | HIGH | 6.2.11 |
| spring-expression | 6.2.9 | CVE-2026-41850 | HIGH | 7.0.8, 6.2.19 |
| spring-webmvc | 6.2.9 | CVE-2026-41842 | HIGH | 7.0.8, 6.2.19 |
| spring-webmvc | 6.2.9 | CVE-2026-41845 | HIGH | 7.0.8, 6.2.19 |
| spring-webmvc | 6.2.9 | CVE-2026-47884 | CRITICAL | 7.0.9 |
| spring-webmvc | 6.2.9 | CVE-2026-47890 | CRITICAL | 7.0.9 |
| pytest | 8.3.5 | CVE-2025-71176 | MEDIUM | 9.0.3 |
| starlette | 0.46.2 | CVE-2025-54121 | MEDIUM | 0.47.2 |
| starlette | 0.46.2 | CVE-2025-62727 | HIGH | 0.49.1 |
| starlette | 0.46.2 | CVE-2026-48710 | MEDIUM | 1.0.1 |
| starlette | 0.46.2 | CVE-2026-48817 | MEDIUM | 1.1.0 |
| starlette | 0.46.2 | CVE-2026-48818 | HIGH | 1.1.0 |
| starlette | 0.46.2 | CVE-2026-54282 | LOW | 1.3.0 |
| starlette | 0.46.2 | CVE-2026-54283 | HIGH | 1.3.1 |

## Publication boundary

The six host matches were all in the ignored NumPy MT19937 JUMP_TEST_DATA fixtures at lines 23, 24, 29, 30, 35 and 36. They are deterministic random-generator test vectors. The original generated pytest directory permission warning limits the broad directory scan. Neither directory is published. No third-party files or Gitleaks rules were edited.

The snapshot combines 11 index blobs with 207 eligible additions, including the legacy dashboard and its dependency-free lockfile. Git hash-object checks line-ending conversions without writing objects. The 218 files include the workflow, lockfiles, manifests, documentation, verification scripts and both evidence copies. Five SHA-256 checks per copy passed. The largest file was 280689 bytes. The template's credential fields are empty. Local environment files, secrets, IDE state, databases, backup files, build output, sessions, virtual environments, models and raw reports must remain excluded. Recheck any later edits and the final index.

Review the [binary and identity limitations](SECURITY_AUDIT_REPORT.md) before publication. The earlier OCR and PDF checks and current fallback rules do not prove the absence of secrets in media or history. No separate legacy vulnerability result is available. The scanner script stores redacted Gitleaks JSON and separate worktree, snapshot and legacy Trivy reports under ignored .verify. Findings remain private. Review scanner diagnostics for partial coverage. A directory scan can miss unresolved Maven dependencies and indirect Python packages. pip-audit resolves Python requirements, npm audit evaluates the Node lock graph and the packaged JAR and Linux images need their own scans.

## Host verification

Run from the integration root in Windows PowerShell. Check each exit code before treating a gate as passed. The Maven online run must populate the cache before offline regression. Run the security script even if another independent gate fails.

~~~powershell
git rev-parse --show-toplevel
git branch --show-current
git rev-parse --short HEAD
git diff --cached --name-status
git diff --cached --check
$dir = (New-Item -ItemType Directory -Force .verify\phase72-host).FullName
$py = '.\.venv\Scripts\python.exe'
& $py -m pip install -r ml-service/requirements.txt
& $py -m pip check
& "$env:TEMP\signal-security-tools\Scripts\python.exe" -m pip_audit -r ml-service/requirements.txt
mvn.cmd -B -ntp -f platform-backend/pom.xml verify
mvn.cmd -B -ntp -f platform-backend/pom.xml org.apache.maven.plugins:maven-help-plugin:3.5.2:effective-pom "-Doutput=$dir\effective.xml"
mvn.cmd -B -ntp -f platform-backend/pom.xml dependency:tree "-DoutputFile=$dir\tree.txt"
Push-Location dashboard
try {
  npm.cmd ci --no-audit
  npx.cmd --no-install playwright install chromium
  npm.cmd audit
} finally { Pop-Location }
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\tests\verify-contracts.ps1
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\tests\trace-verification.ps1
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\run-regression.ps1
actionlint .github/workflows/check.yml
helm lint infrastructure/helm --namespace observer-demo
helm template lab infrastructure/helm --namespace observer-demo | Out-Null
& $py ci/publication.py
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\scan-publication.ps1
~~~

The [pre-push checklist](PRE_PUSH_CHECKLIST.md) includes isolated Compose configuration validation. The workflow uses Java 21, Python 3.12, Node 24, Chromium with Linux dependencies, masked temporary CI credentials, disabled simulations and recovery, emergency stop, runner-only cleanup, read-only repository permissions and sanitized short-lived artifacts. Cache keys cover both Python manifests. The Python floor is 30. Hosted execution is pending. Backend and ML images need a future authorized rebuild and image scans after the blockers are resolved.
