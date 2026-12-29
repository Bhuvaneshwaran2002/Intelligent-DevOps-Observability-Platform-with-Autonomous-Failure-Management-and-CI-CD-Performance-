# Test report

## Phase 7.4.1 · 28 December 2026

| Check | Local result | Evidence |
|---|---|---|
| Windows regression | PASS 124/124 | Java 50, Python 30, Node filters 4, static Playwright 14, browser Playwright 10, trace/readiness 16. Zero failures or skips. Run directory `.verify/regression-20261228-183545-912-30980`. |
| Standard Maven verify | PASS | Local Maven repository, offline, 50 tests and repackaged observer-1.jar. Packaged version checks passed. |
| Python 3.12 compatibility | PASS on Windows | Regression used 3.12.14 and project venv packages. pip check passed. Linux wheel installation remains unverified. |
| Maven resolution and inventory | PASS with cached inputs | Dependency plugin 3.10.0 resolved dependencies offline. The fresh runtime tree matched all 158 coordinates in an earlier Trivy POM inventory. This checks the coverage logic only. |
| Maven coverage failure path | PASS | On a private copy of an earlier scan report, removing org.postgresql:postgresql made the checker fail and identify version 42.7.15. |
| Workflow syntax and ML handler smoke | PASS | Workflow YAML parsed, the Maven Bash step passed bash -n, and Windows Python exercised health and prediction with an empty model directory. |
| Generator contracts | PASS | Offline verification and seven-row read-only fixture passed. |
| Publication rules and evidence | PASS | 221 tracked entries plus one new checker, zero flags and 10/10 evidence hashes. Snapshot uses the index for tracked paths. |
| Gitleaks, Trivy worktree/candidate/legacy, actionlint, Helm lint/template | BLOCKED | Local scanner executables denied execution. Helm executable inaccessible. |
| npm audit and pip-audit | BLOCKED | npm advisory endpoint inaccessible. pip-audit could not upgrade pip in its temporary resolver environment. |
| Candidate Docker builds and runtime checks | BLOCKED | Docker CLI unavailable and WSL distribution access denied. Image scans, Linux wheel smoke tests and nginx syntax execution NOT EXECUTED. |
| Updated hosted workflow | NOT EXECUTED | Last actual run used c07e6ea. |

The first hosted run passed both application build jobs, ML contracts, browser checks, verification contracts, chart rendering and summary. Docker integration succeeded before the ML and dashboard image scans failed. The security job stopped at Maven Central's 429. [First run](https://github.com/Bhuvaneshwaran2002/Intelligent-DevOps-Observability-Platform-with-Autonomous-Failure-Management-and-CI-CD-Performance-/actions/runs/52270198016) · [Package findings](SECURITY_REMEDIATION_REPORT.md)

## 20 December 2026

## Phase 5.1 · Dashboard navigation · 20 December 2026

### Windows verification

**Full local regression passed 79/79** with exit code 0, no failures, skips or blocked stages. Java passed 27, Python 27, Node filters 4, static Playwright 12 and browser Playwright 9. This includes the original 76 cases and three new tests. The report is stored locally at `.verify/regression-20261220-223108-916-27148/report.md`. The script used the Python 3.12 base override with project packages and omitted optional live mode.

The standalone production build passed TypeScript and Vite. Node filters passed 4/4 and static tests passed 12/12. The browser suite passed 9/9 in 53.6 seconds. Six viewport tests exercised all 14 views, browser back and forward, and reload with sign-in at the same URL. Three additional cases cover request cancellation, Service Health data and lazy module recovery. Playwright reported no uncaught page exceptions. The browser suite uses local archived and mocked API responses.

Installed versions were React Router and React Router DOM 7.18.8, React and React DOM 18.3.1, Vite 6.4.6, PostCSS 8.5.35 and Playwright Test 1.66.1. The Windows host previously reported zero vulnerabilities. Both local npm audit attempts failed to reach the registry advisory endpoint (EACCES). This run has no independent vulnerability count.

### Reproduction and diagnosis

The existing Windows preview passed all six responsive tests. To reproduce the reported failure, an isolated Vite build changed only the route effect in `dashboard/src/main.tsx` to return `window.scrollTo(0, 0)`. At 1920×1080 the URL reached `/service-health` and the dashboard was still mounted immediately after the click. Both console and Playwright pageerror then reported `TypeError: n is not a function` at `react-DdN8dEqA.js:40:22463`. React emptied `#root`, leaving only the hidden Recharts measurement span containing 0. No failed requests or HTTP errors occurred during this transition.

Chromium returned a thenable from `scrollTo`. React 18.3.1 tried to call it as effect cleanup when the route changed. The existing block-bodied effect discards the return value. BrowserRouter, NavLink and useLocation worked with React Router 7.18.8 throughout the fixed run.

After rebuilding with `npm run build`, TypeScript and Vite passed. `npm test` passed 4 Node and 12 static tests. `npm run test:browser` passed 6 of 6 in 51 seconds, including back, forward and reload checks. The 1920×1080 case now guarantees a Promise return and five other sizes use native scrolling. These 22 dashboard checks are separate from the earlier full regression run.

### Route state follow-up

Route changes now reset the dashboard controls in a layout effect before paint. Data loading waits for the reset to avoid sending the previous service or page with a new request. The responsive tests now enter a filter on Overview and verify that Service Health clears it. TypeScript and Vite passed again, along with 4 Node, 12 static and 6 responsive tests (49.4 seconds for Chromium).

### Lazy loading and Suspense

Service Health renders directly. Overview loads the views module on demand. A new Chromium test delays and aborts that module, verifies the loading message and error alert, navigates to Service Health, then returns to Overview and recovers by reloading and signing in. The route-specific error boundary keeps navigation available. TypeScript and Vite passed, along with 4 Node, 12 static and 7 browser tests (six viewport runs and one recovery test, 52.2 seconds).

### Service Health rendering

All six viewport tests verify three populated tables and the expected service count using archived measurements. A separate mocked Chromium test verifies status values, zero request rates, missing metrics, latency and CPU units, missing and empty inventories, and recovery on refresh. TypeScript and Vite passed. The dashboard run passed 4 Node, 12 static and 8 browser tests. This run did not contact a live backend.

### Request cancellation and session isolation

The mocked browser test delivers late HTTP 401 responses after a replacement login, refresh, navigation and sign-out followed by sign-in. It checks that the client aborts the old requests and keeps the new session usable. A focused rerun also verified that a current 401 ends the session. No command reached a backend. TypeScript and Vite passed, along with 4 Node, 12 static and 9 browser tests (56.1 seconds for the browser suite).

### Vite manual chunks

Two in-memory production builds on Windows measured 71,957 gzip bytes of startup JavaScript with the current rules and 72,067 with automatic splitting. Vite supplied forward-slash module IDs. React, React DOM and Scheduler share one chunk, React Router is in the entry, and the views module imports Recharts. The existing rules were retained. Both focused browser tests passed, including a new assertion that direct Service Health visits and refreshes request none of the views, charts or telemetry chunks.

## Phase 5 · Regression and quality assurance · 18 December 2026

### Supplied Phase 4 Windows baseline

The user reported 62 passed and 0 failed across the latest respective runs. DecisionTest passed 12/12, InfrastructureTest 4/4, SourcesTest 7/7, Python ML 20/20, Node filters 4/4, static rendering and filters 9/9, and responsive Chromium 6/6. TypeScript and the Vite production build passed. Initial JavaScript was 194.69 kB, initial gzip 63.63 kB, largest chunk 407.16 kB and host build time 6.42 seconds. These counts exclude the separate login-only check and remain separate from the Phase 5 rerun.


### Phase 5 execution on Windows

The final local regression run returned exit code 0 with **76 passed, 0 failed, 0 skipped and 0 blocked stages**. Phase 6 was excluded. Java passed 27 (DecisionTest 14, InfrastructureTest 4, SourcesTest 9), Python passed 27 (22 ML, four deployment checks and one trial aggregation check), Node filters passed 4, static Playwright passed 12 and responsive Chromium passed 6. TypeScript and Vite passed. Vite reported 23.12 seconds in this environment, initial JS 194.69 kB, initial gzip 63.63 kB and largest chunk 407.16 kB.

The initial script run reported 75 passed and one failed and correctly returned 1. A new assertion expected an exact status matcher instead of PromQL's regex matcher for 5xx. The assertion was corrected. The final script also resolves the test classpath from the POM using the local Maven repository. The output is in .verify/regression-20261218-201213-181-24364/report.md. This is an ignored, machine-local artifact.


The Windows workaround compiled fresh source and tests. javac still logged AccessDeniedException while closing an archive, but exited 0. Fresh class checks and Surefire XML confirmed execution. The project .venv launcher could not find its base Python. The alternate Python 3.12 command in [SETUP_GUIDE.md](SETUP_GUIDE.md) loaded the project packages. Pytest recorded one Starlette deprecation warning. No operational model was trained. See [run-regression.ps1](scripts/run-regression.ps1) for timeouts and exit handling.

### Compatibility review and defect coverage

| Boundary | Source and offline evidence | Live work outstanding |
| --- | --- | --- |
| React, nginx, Spring MVC | nginx preserves /users/ for the gateway and /ops/ for platform. Login sends name and password and returns token and role. JWT roles map to prefixed authorities. User listing, policy and role changes are administrator-only. Other operations writes require an administrator or DevOps Engineer. The live review now compares the action control to the saved policy instead of assuming RESTART. | Authentication, 401/403 outcomes, role changes after JWT issuance and actual proxy routing |
| PostgreSQL and Flyway | Dashboard history names match the backend allowlist and V1 tables. History uses row_to_json with nested detail. V2 supplies incident links, revision fields and recovery_source. The migration files and db volume mapping are unchanged. | Migration rehearsal against a disposable PostgreSQL 16 database and live JSONB reads |
| Spring, Prometheus and Grafana | Six Compose JVM targets match the commerce scrape job and service labels. Both error-rate series exclude actuator requests. Invalid explorer service or metric returns 400. Grafana provisioning references Prometheus, Loki and Jaeger. All six dashboard JSON files contain panels. | Real scrape labels, available histogram buckets and Grafana queries |
| Alloy and Loki | Structured files use shared /logs and the commerce job. The source queries nanosecond ranges and extracts data.result. The UI tolerates absent streams, incomplete tuples and the JSON literal null. | Actual ingestion, labels, permissions and recent application events |
| OpenTelemetry and Jaeger | OTLP HTTP uses jaeger:4318/v1/traces. Queries use port 16686 and the data array. The UI converts microseconds to milliseconds and handles a missing processes map. Routine trace and log filters are covered. | Cross-service trace propagation, sampling and correlation |
| ML and reports | /predict consumes service and features. /ops/model forwards /model-metrics with models and evaluations. Untrained scores remain nullable. Invalid manifest shapes return INVALID even without a model. API-labelled evaluations now show and export observations_sha256 without the single-episode disclaimer. The measured bundle matches the original five files byte for byte and by SHA-256. | Active-model version matching and persistence on the deployed models volume |
| Incident lifecycle | Broken sampling clears confirmation streaks. Healthy traffic can resolve a pending symptom incident. Idle availability reconciliation still requires uptime. Action verification still requires traffic, clean errors, finite latency and independent deployment checks. Natural resolution cannot claim a platform rollback. | Observe the patched polling loop and persisted timeline under real traffic |
| RCA and recovery | Reviewed evidence ranking, recommendation matching, approved modes, service allowlist, attempt limit, cooldown, stopped policies and platform feature gates. The emergency stop endpoint stops service policies and running trials. Platform environment gates are separate. No policy or trial requests were sent. | Runtime stop enforcement, authorization and cluster verification remain unexercised |
| Export | Chromium checks archived evaluation CSV content, print invocation and PDF generation separately. | Native print dialog and authenticated exports with current records |

The repository root was largely untracked at inspection. This review used current files and earlier test records, with no commit-by-commit reconstruction.


### Dependency review

Two npm audit attempts failed at registry access, including a retry with a writable local cache. The npm debug log recorded EACCES. The earlier six high and one critical findings cannot be reconciled to a current audit total. A targeted review identified these version matches. The table gives fixes for individual advisories, not a complete safe-version guarantee.

| Installed dependency | Advisory and fixed version for that issue | Exposure |
|---|---|---|
| Vite 6.3.5 | [Critical development server issue, 6.4.6](https://github.com/advisories/GHSA-p4f5-76q4-ffq7) | Restricted the development host explicitly to loopback. Keep it private. nginx serves built assets. |
| Playwright 1.52.0 | [High installer issue, 1.55.1](https://github.com/advisories/GHSA-7mvr-c777-76hp) | Browser installer risk. Used installed Chromium. |
| @remix-run/router 1.23.0 | [High redirect issue, 1.23.2](https://github.com/advisories/GHSA-2w69-qvjg-hvjx) | No untrusted loader or action redirects identified. |
| react-router 6.30.1 | [Navigation redirects, 6.30.2](https://github.com/remix-run/react-router/security/advisories/GHSA-9jcx-v3wj-wh4m) | Dashboard links come from a fixed page list. Verify the transitive router version when updating react-router-dom. |
| PostCSS 8.5.3 | [CSS output escaping, 8.5.10](https://github.com/postcss/postcss/security/advisories/GHSA-qx2v-qp2m-jg93) | No user-submitted CSS embedding was identified. |
| Starlette 0.46.2 in the host virtual environment | [Multipart processing, 0.47.2](https://github.com/advisories/GHSA-2c2j-9gv5-cj73) | ML routes accept JSON. Review compatible FastAPI and Starlette versions together. |

No dependency versions or lockfile integrity entries were changed. Patched frontend tarballs were unavailable in the local cache. The dashboard Dockerfile now uses npm ci with the committed-format lockfile. Resolve upgrades in a registry-enabled environment, inspect the lockfile diff and rerun the full script. A comprehensive Maven, Python, npm and container image scan is still outstanding.

---

## Phase 4 · Dashboard verification · 18 December 2026

### Windows results supplied for Phases 1–3

| Suite | Passed |
| --- | ---: |
| DecisionTest | 12/12 |
| InfrastructureTest | 4/4 |
| SourcesTest | 7/7 |
| Python ML | 20/20 |
| Frontend filters | 4/4 |
| Static React evaluation rendering | 3/3 |
| **Total** | **50/50** |

Zero failures. These results supersede earlier pending source checks below. The three rendering tests originally passed through esbuild CommonJS output with `diagnostic.config.cjs`. They exercised static markup. The prior run did not verify a live browser or deployment.

### Phase 4 results on this Windows host

- TypeScript 5.8.3 and Vite 6.3.5 production build passed. The default chunk warning threshold is unchanged.
- Node filter tests passed 4/4. Static Playwright tests passed 9/9, comprising the original three React rendering checks and six log and trace filter specs.
- Chromium production preview passed 6/6 viewport cases across 14 pages (84 page and viewport combinations). Required login fields passed 1/1. Five authenticated cases skipped because ADMIN_PASSWORD was unset.
- This execution had **20 passed, 0 failed, 5 skipped**. Several tests overlap the prior 50. Java and Python were not rerun in Phase 4.
- Viewports were 1920×1080, 1366×768, 1024×768, 768×1024, 390×844 and 360×800. Tests checked navigation, mobile focus and Escape, headings, encoding, document and table overflow, chart rendering, invalid threshold and duration, the infrastructure HTTP 500 fallback and dismissing a recovery confirmation. An early assertion also counted the empty user ID. It now targets the threshold field. A later rerun caught a stale Escape handler, fixed before the final pass.
- Report checks read TP from the downloaded evaluation CSV, intercepted the print request and separately generated a nonempty Chromium PDF. The native print dialog and physical printing were not exercised.
- The [24 preview screenshots](docs/screenshots/phase4/) show Overview, Service Health, Reports and Settings. Requests were intercepted locally using the archived http-1 baseline, model, evaluation, policy modes, schema defaults and empty states. The test adapter does not validate ML publication. No production data was changed. Populated live logs, traces, incidents, running trials, authenticated actions, cluster inventory, deployment and a full accessibility audit remain unverified.

### JavaScript budget

Decimal kB, measured from production assets with per-file gzip. Initial load includes the entry and preloaded React. The signed-in Overview also requests the chart library and view module.

| Scope | Before | After | Before gzip | After gzip |
| --- | ---: | ---: | ---: | ---: |
| Initial login | 612.99 | 194.69 | 178.08 | 63.63 |
| Through Overview | 612.99 | 615.25 | 178.08 | 179.94 |
| Largest file | 612.99 | 407.16 | 178.08 | 111.41 |
| All JavaScript | 612.99 | 622.35 | 178.08 | 182.87 |

The initial transfer fell by 68.2% raw and 64.3% gzip. Total gzip increased by 4.79 kB. The chart library accounts for the largest chunk. Separate telemetry and chart imports defer work by route. A bounded session cache reuses GETs for up to 20 seconds. Manual refresh and successful actions invalidate it. Route changes abort pending reads. Hidden tabs and ongoing loads suppress polling. Only Overview, Service Health and Infrastructure fetch the overview endpoint.

### Playwright discovery and Windows reproduction

On Windows 11 with Node 24.19.0 and Playwright 1.52.0 the original TypeScript discovery stalled. With an identical one-test TypeScript file and a CommonJS config, discovery listed one test in a CommonJS package and timed out after 18 seconds in an ES module package. This isolates the observed difference to module loading. The underlying runtime cause remains unconfirmed.

Use the npm scripts below. The runner uses esbuild transformSync to avoid parent-directory enumeration and Playwright's ESM TypeScript loader. It emits only selected specs into an isolated CommonJS directory, retains source maps and cleans up on exit. The original evaluationRender.spec.ts is unchanged. The temporary diagnostic config and three diagnostic specs were removed after the replacement passed. Add new suites or specs to run-tests.mjs. The preview uses loopback port 4173 and closes when the runner finishes.

```powershell
Set-Location ./dashboard
node --version
node node_modules/typescript/bin/tsc --noEmit
npm.cmd run build
npm.cmd run test:filters
npm.cmd run test:static
$env:LAB_SCREENSHOTS = '1'
npm.cmd run test:browser
Remove-Item Env:LAB_SCREENSHOTS
$env:LAB_PREVIEW = '1'
npm.cmd run test:live
Remove-Item Env:LAB_PREVIEW
```

These commands assume the installed dependencies and Playwright Chromium. For a fresh checkout use npm.cmd ci and npx.cmd playwright install chromium first. The preview live suite needs the existing local API proxies for authenticated tests. For an already deployed dashboard leave LAB_PREVIEW unset, set DASHBOARD_URL to the intended dashboard and run npm.cmd run test:live with ADMIN_PASSWORD supplied privately through the process environment. No deployment was performed.

---

## Environment and execution boundaries

The Windows host was running an existing Compose deployment. Git, Java 21, Maven 3.9.16, Node 24 and installed frontend dependencies were usable. PowerShell could not invoke Docker, Helm or kubectl. The Docker Desktop process was visible. The Windows virtual environment pointed to an inaccessible interpreter, so test runs used bundled Python 3.12.14 with the project virtual environment's site-packages and a unique temporary pytest base. No registry, firewall, global Git or execution-policy changes were made.

## Build and unit tests

- Initial Maven test compilation failed because javac could not resolve main classes through the restricted Windows directory classpath. Maven was retried with the existing cache and a forked compiler. The emitted main classes were packed into a temporary local-test-support JAR under target. The two test sources were compiled against it and cached dependencies with javac -proc:none -parameters. The environment reported an AccessDeniedException while closing cached JARs. The final Maven command ran compile, surefire:test, jar:jar and spring-boot:repackage. It returned BUILD SUCCESS. A conventional clean verify remains a host check.
- Surefire ran DecisionTest (5) and InfrastructureTest (4). Total 9 passed, 0 failed, 0 errors, 0 skipped. Tests include missing mount, partial RBAC, MockMvc GET /ops/infra, Compose no-cluster access, idle resolution, availability startup confirmation and dry-run controls.
- npm.cmd run build initially failed during esbuild config discovery. Vite native config loading corrected it. The final TypeScript and Vite production build succeeded. The main JavaScript bundle still exceeds the default 500 kB warning threshold.
- python -m pytest -p no:cacheprovider with a fresh --basetemp in ml-service ran 8 tests successfully. The suite covers persistence, inference, validation, missing features, risk bands, chronology and labelled calculation. Separately, the earlier trial-aggregation test preserved failed and censored observations.
- Earlier schema checks exercised V1 and V2 in PostgreSQL 18.6 stand-alone mode. No live schema reset or migration was needed. Prior analytics fixture produced the expected 120 build seconds and 600 lead seconds, then rolled back. Those are test values only.

## Live checks

| Interface | Observation |
|---|---|
| http://localhost:3000 | HTTP 200 on original dashboard |
| http://localhost:8080/actuator/health | HTTP 200 |
| http://localhost:8081/ops/overview | Authenticated HTTP 200, five reporting |
| http://localhost:8081/swagger-ui/index.html | HTTP 200 |
| http://localhost:8081/ops/infra | Original HTTP 500. Loki stack identified missing /var/run/secrets/kubernetes.io/serviceaccount/namespace in Cluster.request called by Ops.infra |
| http://localhost:3001/api/health | HTTP 200, six dashboards, three datasource health checks OK |
| http://localhost:9090/-/ready | HTTP 200, platform and five monitored services up |
| http://localhost:16686/api/services | HTTP 200, order operation query confirmed multi-service propagation |
| http://localhost:8000/docs | HTTP 200 on pre-update ML service |

tests/api.py printed “Commerce, authorization and overview checks passed”. It created disposable customer and store records and restored the temporary engineer to Viewer. The additional normal workload used paid simulated checkouts and profile/catalog requests. tests/observations.py saved [signal counts](docs/experiments/http-1/signals.json). Requests and latency were absent during inactivity and became measurable with traffic. Querying Jaeger by operation avoided selecting only probes. Fifteen sampled order traces each included api-gateway, order-service, product-service and payment-service. A fresh order matched a Loki entry on trace ID and the request's supplied correlation ID.

## UI test method

The standard Playwright runner stalled in this restricted process. A direct Playwright review launched Edge against the built Vite preview with live proxies. The first run exposed an exception when switching from metric arrays to log streams. The fix rejects mismatched response shapes and suppresses stale view data. Subsequent checks visited all 14 routes at desktop width. A responsive navigation defect was retested on four views at 390 px. The preview explicitly reports the old Infrastructure 500 and falls back to the existing service snapshot. Saved settings matched RESTART. The review downloaded incidents.csv and generated [the dashboard PDF](docs/experiments/http-1/dashboard.pdf). This is a navigation and rendering test, not exhaustive control coverage.

## Reproduction on host

Use SETUP_GUIDE.md for normal build and deployment. With ADMIN_PASSWORD available only in your local process, run the following from the project root.

```powershell
.\.venv\Scripts\python.exe tests\api.py
.\.venv\Scripts\python.exe tests\observations.py
Push-Location dashboard
npm.cmd run build
$env:LAB_BROWSER='msedge'
node review.mjs
Pop-Location
```

The API suite writes lab fixtures. The observations script reads existing data and refreshes signals.json. Archive evidence before repeating. tests/ml_http.py ran the revised FastAPI server on an ephemeral socket. It verified five persisted model reloads, predictions, metadata, held-out evaluation and a measured peak-error query. The peak risk was Critical and the anomaly flag was false. No live Kubernetes action, forced rollback, external GitHub workflow or extra fault trial was performed.

## Phase 2 verification update — 18 December 2026

### Prior Phase 1 host verification
The user reports successful Windows-host verification on 18 December 2026: Java compilation and test compilation `BUILD SUCCESS`; `DecisionTest` 12/12; `InfrastructureTest` 4/4; total 16/16, failures 0, errors 0, skipped 0. These results were supplied by the user and were not rerun by this execution.

### Phase 2 source changes and verification
- Loki queries now validate supported service names and a 1–1440 minute lookback, and construct explicit nanosecond `start` and `end` bounds. Selectors deliberately use the `filename` label produced by Alloy's `/logs/*.log` file source and map service names to `/logs/{service}.log`.
- Missing or empty Loki/Jaeger result arrays are represented as empty results; Loki and Jaeger transport failures become HTTP 502 and are shown separately from no-match states.
- Trace requests use a 500 candidate limit. The dashboard classifies entry-point spans when parent references are available (otherwise all spans), filters routines and search terms before limiting display to 100, and retains all spans for kept traces. Mixed business traces remain visible; a probe-root trace remains excluded even if it has a downstream span with a business-like operation. The Include routine traces control includes routine-only traces.
- Routine log hiding retains WARN/ERROR/FATAL messages. Search also checks parsed service, severity, message, trace, and correlation fields.
- Local verification: `npm.cmd run build` passed (TypeScript and Vite production build). `npm.cmd run test:filters` passed 4/4 Node regression tests. Production build reports the existing large JavaScript chunk advisory (>500 kB).
- Backend Maven verification is blocked in this environment. The supplied Maven executable was found, but Maven's default cache `$HOME\.m2\repository` is not writable here; with a workspace-local cache, Maven Central access fails with `Permission denied: getsockopt`. Backend source tests are added but remain uncompiled/unexecuted here.
- Browser/Playwright verification was attempted but the runner produced no output and remained blocked in this process environment; it was stopped. No claim of browser or live Loki/Jaeger runtime verification is made.

### Windows host verification commands
Run from the repository root after the host's Maven repository/network access is available:

```powershell
Push-Location platform-backend
mvn.cmd '-Dtest=DecisionTest,InfrastructureTest,SourcesTest' test
Pop-Location
Push-Location dashboard
npm.cmd run build
npm.cmd run test:filters
Pop-Location
```

The new backend `SourcesTest` must pass before marking Phase 2 backend verification complete. After redeployment, verify `/ops/explore?service=order-service&metric=logs&minutes=60` returns lines for normal requests, returns an empty array when no matching lines exist, and returns 502 with a Loki-specific message when Loki is unavailable. Verify routine-only traces disappear by default, mixed business traces remain, and Include routine traces restores routine-only results.

## Phase 3 verification update — AI and ML evaluation integration

### Phase 2 host results supplied by the user
Windows verification reported by the user on 18 December 2026: Java compilation `BUILD SUCCESS`; DecisionTest 12/12, InfrastructureTest 4/4, SourcesTest 7/7; 23/23 backend tests; frontend filters 4/4; combined 27/27; TypeScript and Vite production build passed; failures/errors/skips 0. These are supplied host results, not rerun by this execution.

### Measured evidence validation
The original files under `docs/experiments/http-1` were preserved. Independent CSV/hash inspection in this environment confirmed: baseline.csv 215 rows, probes.csv 110 requests, samples.csv 32 total windows with 17 labelled windows. Recalculation from the labelled rows yielded TP=3, TN=11, FP=1, FN=2; accuracy 82.352941%, precision 75%, recall 60%, F1 66.666667%, FPR 8.333333%, and FNR 40%. Those values match the stored evaluation.json. The evaluation's model version matches models.json for product-service: `2026-12-17T13:29:22.995734+00:00`; the recorded algorithm is Isolation Forest, source `measured-normal`, 43 samples (34 fit, 9 calibration), threshold 0.136303768735075. The labelled sample timestamps are after training and strictly increasing, and sample anomaly flags agree with score > threshold. The five source evidence files were copied byte-for-byte into the ML image context and their SHA-256 hashes pinned in the new manifest. These figures are preliminary evidence from one episode with potentially overlapping windows, not publication-quality validation.

### Phase 3 source implementation
- Confirmed source-level cause for `evaluation: null`: `/model-metrics` only looked for `<service>.evaluation.json` under `/models`; the historical evaluation existed under `docs/experiments/http-1` and was neither loaded nor bundled into the ML image. `/model-metrics` now returns per-service evaluation states (VALID, MISSING, UNAVAILABLE, MODEL_UNAVAILABLE, INVALID, or MISMATCHED_MODEL_VERSION) and preserves the compatible `evaluation` list for valid reports.
- A bundled evidence loader checks file hashes, dataset counts, raw confusion counts, recalculated metrics, HTTP probe totals, labels/timestamps, model service/version/algorithm/training counts and threshold before publication. It publishes only when the active product-service model version matches the historical run. A matching report is atomically persisted under `/models`; the named Compose volume already persists that directory. A mismatch never overwrites an existing report.
- `/evaluate` now emits versioned, validated reports with a hash of the labelled observations. Predictions distinguish heuristic risk scores from Isolation Forest scores and return explicit anomaly status, model version/threshold, and observed/missing feature lists. An untrained model returns `anomaly: null`.
- The AI Predictions and Reports pages now distinguish heuristic risk from model anomaly detection, show model/training details and evaluation status, and render metrics, a confusion matrix, model/dataset provenance, a CSV export, and preliminary/overlap caveats.

### Phase 3 verification in this execution
- Dataset and provenance arithmetic/hash checks: passed using Node.js against the original CSV/JSON files; copied evidence files matched byte-for-byte.
- `npm.cmd run build`: passed (TypeScript and Vite production build); Vite reports the existing >500 kB chunk advisory.
- `npm.cmd run test:filters`: passed 4/4.
- TypeScript compilation of the new `evaluationRender.spec.ts`: passed.
- 11 Python provenance/API/prediction tests were added but not executed: no `python`, `py`, or `pytest` executable is available in this execution environment. Maven offline tests were also attempted and blocked because its default `$HOME\.m2\repository` cache is not writable. The Playwright SSR rendering tests were attempted but the runner stalled without output and was stopped. No Python, backend, browser, or live ML API pass is claimed here.
- No models were retrained. No Docker images were rebuilt and no containers, Kubernetes workloads, recovery policies, or database records were changed.

### Windows verification commands
Run from the repository root:

```powershell
Push-Location ml-service
python -m pytest -q tests
Pop-Location

Push-Location platform-backend
mvn.cmd -o '-Dtest=DecisionTest,InfrastructureTest,SourcesTest' test
Pop-Location

Push-Location dashboard
npm.cmd run build
npm.cmd run test:filters
npm.cmd run test:static
Pop-Location
```

For live publication, rebuild/recreate only the ML service later so the new `data/` bundle is present in the image. Preserve the existing `models` volume. This deployment step was not performed in this phase.


## Phase 6.6 | 21 December 2026

The supplied host baseline remains 79/79. The initial agent run passed 88/89. The superseded-session test exposed Recovery priming a cached overview used by Service Health. Recovery now bypasses that cache. The final run [.verify/regression-20261221-071550-509-27376/report.md](.verify/regression-20261221-071550-509-27376/report.md) returned exit 0 with 92 passed, zero failed, skipped or blocked.

| Suite | Passed |
|---|---:|
| Java | 35 |
| Python | 29 |
| Node filters | 4 |
| Static Playwright | 14 |
| Browser Playwright | 10 |

Java main/test compilation, TypeScript and Vite passed. Windows javac reported AccessDeniedException during archive disposal despite successful builds and fresh Surefire results. Vite ignored React Router use-client directives. Python used a local 3.12.14 base with project .venv packages because the configured 3.12.10 executable was inaccessible. Starlette emitted a deprecation warning. CommonJS/esbuild runner, timeouts and browser exception checks remain intact. Offline PowerShell contracts passed separately. Two npm audit attempts failed at the registry. The operator's zero-vulnerability result remains historical.

The [live report](LIVE_INTEGRATION_REPORT.md) distinguishes the agent's 39 blocked runtime checks from the passing regression. Reproduce via the [Windows guide](DEPLOYMENT_GUIDE.md#phase-66-targeted-compose-update).


## Phase 6.10 | 21 December 2026

[Full local run](.verify/regression-20261221-075137-306-31500/report.md) passed 109/109 with exit 0, zero failures, skips or blocked stages. The 92 prior tests remain. The new cases comprise 16 deterministic Windows PowerShell contracts and one Spring MVC binding test.

| Suite | Passed |
|---|---:|
| Trace comparison and Loki readiness | 16 |
| Java | 36 |
| Python | 29 |
| Node filters | 4 |
| Static Playwright | 14 |
| Browser Playwright | 10 |

Java compilation, TypeScript and Vite passed. Windows javac still reported archive-close access exceptions despite successful fresh class output and Surefire results. The agent used the Python 3.12 base override with project packages. The user reported zero npm audit vulnerabilities for the current Windows deployment. No dependency change was required.

The new MVC fixture sends minutes=60 with explicit timestamps and verifies the exact map handed to fetchTraces, including service, both microsecond bounds and limit 500. A missing end timestamp returns HTTP 400. PowerShell tests cover reordered and normalized IDs, duplicates, convergence, persistent loss, reversed and out-of-range windows, total and limit truncation, empty results, malformed upstream availability, span changes, transient HTTP 503, persistent readiness failure, connectivity and redaction. The previous offline generator and relationship checks remain in tests/verify-contracts.ps1.

The [live verification](.verify/live-20261221-074951-407-9376/report.md) recorded 113 passes, zero failures, 11 blocked, one skipped and one not configured. See [attempt data](.verify/live-20261221-074951-407-9376/trace-comparison.json). These are separate from regression case counts.


The [repeat live run](.verify/live-20261221-123533-794-14668/report.md) matched 166/166 on both paired reads with zero failures and the same outstanding statuses. Offline verification and generator contract checks passed separately.


## Phase 7.5.3 | Integration worktree validation

The agent ran scripts/run-regression.ps1 on phase7-integration. [Local output](.verify/regression-20261221-132239-500-35344/report.md) is ignored by Git. Exit 0 with 113 passed, no failures, skipped cases or blocked regression stages. Earlier Windows application results of 109 tests and 134 live passes belong to the original deployment. This phase never exercised that deployment.

| Check | Status | Evidence |
|---|---|---|
| Java | PASS | 40 Surefire cases, including four new analytics fixtures and prior 36 |
| Python | PASS | 29 cases including deployment, provenance and aggregation. pip check passed |
| Node, TypeScript and Vite | PASS | Offline npm ci, production build and 4 filters |
| Playwright | PASS | 14 static and 10 responsive browser tests across all 14 views |
| PowerShell | PASS | 16 trace/readiness cases plus separate offline generator and monitoring contracts |
| Workflow and scripts | PASS | SnakeYAML 2.4 parsed nine jobs with duplicate keys disabled. All actions use 40-character pins. Bash syntax passed for 28 inline commands and ci/compose.sh. PowerShell parser passed. |
| Report handling | PASS | Converted actual six-suite logs/XML to anonymous reports, including the Windows UTF-8 BOM case. Summary exercised with fixtures. |
| Compose safety logic | PASS | Offline merged fixture accepted safe settings and rejected missing emergency stop. No engine involved. |
| Stock Maven verify | FAIL | The restricted Windows compiler could not resolve main classes on its test directory classpath. In-process compilation also hit a JAR access error. |
| Alternate Java verification | PASS | Existing archive-based regression compiled fresh sources and ran all tests. Separate offline jar:jar spring-boot:repackage succeeded with that output. Archive-close access warnings remain. |
| actionlint and hosted runner | BLOCKED / NOT EXECUTED | No actionlint executable or accessible installer. No remote run triggered. |
| Docker Compose CLI, images, API integration and Helm | BLOCKED | No local binaries. Hosted workflow implements these gates. |
| Security databases | BLOCKED | npm audit could not reach the registry. Gitleaks, pip-audit and Trivy were unavailable. Fallback audit documented separately. |

The agent created a worktree-only Python 3.12.14 virtual environment from cached wheels and installed lockfile dependencies from the local npm cache. Starlette emitted a deprecation warning and Vite ignored React Router client directives. No dependency was downgraded. Reproduce on a network-enabled host using [the checklist](PRE_PUSH_CHECKLIST.md).

## Phase 7.2 verification on 22 December 2026

The operator's 21 December Windows baseline was 113/113 before these changes. The final integration run (regression-20261222-111118-718-39036) exited 1. PASS for 30 Python, 4 Node, 14 static, 10 responsive and 16 trace/readiness cases. Total 74 passed, no failed or skipped test cases. Java compile stage FAIL during parent resolution. Test compilation and execution BLOCKED. No new Java cases were counted. The target is 114 including all 40 Java tests.

TypeScript, Vite, separate offline verification contracts, fresh runtime-only health and OpenAPI checks, and pip check passed. A second clean Python installation ran all 30 tests with one Starlette TestClient deprecation warning. The new API test checks prediction aliases, UTC, service validation, null telemetry and idle behavior without loading operational models. The first browser attempt timed out during launch. Both subsequent browser runs passed without a timeout change.

[Security remediation and host verification](SECURITY_REMEDIATION_REPORT.md) records the offline database comparison and blocked scans. Hosted CI and live deployment tests were not executed.

## Phase 7.2.2 Windows verification, 28 December 2026

The operator reported a successful Spring Boot 4.1.4 build and online and offline Maven classpath resolution. Both supplied Windows reports record 124 passes, zero failures, skips or blocked cases, and exit 0. The reports are under `.verify/regression-20261228-143942-273-19760` and `.verify/regression-20261228-144159-545-5696`. Each includes 50 Java, 30 Python, 4 Node filter, 14 static Playwright, 10 browser Playwright and 16 trace contract cases.

The supplied publication baseline contained 221 files and verified 10/10 evidence hashes. Trivy reported zero findings for the worktree, candidate and legacy dashboard. Gitleaks flagged adjacent Maven artifact names in the packaged dependency verifier. Listing one artifact per line preserves the inventory and all assertions. Local execution against the packaged JAR verified the Spring Boot, Spring Security, Gateway MVC, springdoc, Spring Framework and Jackson checks.

### Preparing a fresh Windows Maven cache

From the integration root with Java 21 and Maven on PATH, run the first two commands online. Use the same Maven settings and local repository for every command. The default regression path uses the POM's test classpath. Running the build alone can leave the Maven Dependency Plugin 3.10.0 or its own dependencies uncached. Confirm the online classpath log selects dependency:3.10.0:build-classpath before disconnecting.

```powershell
mvn.cmd -B -ntp -f platform-backend/pom.xml verify
mvn.cmd -B -ntp -f platform-backend/pom.xml dependency:build-classpath "-Dmdep.outputFile=target/test.classpath"
mvn.cmd -B -o -f platform-backend/pom.xml dependency:build-classpath "-Dmdep.outputFile=target/test.classpath"
.\.venv\Scripts\python.exe ci/verify-java.py
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run-regression.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/scan-publication.ps1
```

The GitHub Actions backend job configures Temurin 21, runs Maven verify against the migrated POM, checks observer-1.jar with the same verifier, requires 50 Java cases and scans the packaged backend. This compatibility review was local.

### Newly executed Windows results

The post-remediation run in `.verify/regression-20261228-145436-276-30808/report.md` passed the same 124 cases with zero failures, skips or blocked cases and exit 0. Offline classpath resolution used plugin 3.10.0. A negative verifier check on a temporary archive with Spring Boot and Jackson 3 removed reported both missing dependencies and returned failure as expected.

Publication preflight verified 221 files (11 index entries and 210 prospective additions), zero policy flags and 10/10 historical evidence hashes. Candidate inventory review found no build directories, local environments, scanner output or regression reports. Gitleaks and all three Trivy passes were BLOCKED because Windows denied execution of the installed binaries. The scanner returned exit 1. Windows also denied execution of actionlint. Hold publication pending a successful run of the publication scanner on the final candidate.
