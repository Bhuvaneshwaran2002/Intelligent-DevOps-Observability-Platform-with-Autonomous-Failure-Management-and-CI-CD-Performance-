# Signal | Phase 6.6 live integration report

21 December 2026. Source and local regression complete. Deployment pending.

## Evidence boundaries

| Evidence | Findings |
|---|---|
| User-verified Windows baseline | 14/14 Compose containers, dashboard HTTP 200, backend UP, ML docs HTTP 200, Prometheus 6/6, Grafana database OK, six Jaeger services, five models, 14 views, 79/79 regression, npm audit zero. Backend e902226c24bd, dashboard a6c53e95108d, ML 9acd8c71f5c0. |
| Existing local Windows artifacts | .verify/traffic-20261220-231305-307-25344/requests.csv, .verify/traffic-metrics.csv and .verify/live-20261220-232107-857-864/report.md. Latest saved incident results are resolved, healthy and unattributed. |
| Agent execution | 92/92 tests, TypeScript, Vite and offline verifier contracts passed. Five archived files match the manifest and image context byte for byte. npm registry requests failed on both attempts. |
| Fresh runtime check | .verify/live-20261221-071825-564-32472/report.md and checks.csv. Seven installed packages passed, 39 checks blocked, optional normal traffic skipped. Docker CLI unavailable. Neither localhost nor IPv4 loopback returned HTTP for the seven published endpoints. This establishes no outage on the operator host. |
| Pending | Rebuild and rerun on the Windows host. No restart, volume change, mutation of operational models, external workflow, fault or approval was performed. |

## Traffic and metrics

The business controllers require a signed login for GET /users/me, /products, /orders and /payments. The generator uses a single request at a time, default 60 seconds at one request per second, rate 0.1 to 5, timeout 1 to 20 seconds. Login/setup is separately identifiable in requests.csv. The opt-in switch -CreateDemoOrder registers a unique customer and creates a private-use catalog item with price and stock of one. POST /orders?product=<id> performs the product lookup, creates a pending order, then calls the local transactional /payments/{id} simulator. It leaves real demo rows. No write switch was used. The catalog is shared, so use only on the isolated lab.

All six Prometheus targets have job commerce and service labels, scraped every 5 seconds. The backend uses one-minute non-actuator rates. Scrape success can coexist with no HTTP series. Once counters exist they can become flat. A flat rate is zero, whereas a mean, percentage or quantile with no observations is undefined. In particular login alone reaches gateway and user service. The saved run has one successful login and 15 successful GETs per path. The following archived sample at 17:43:27.710 UTC on 20 December was about 22 seconds into load. All five had up=1. This supports traffic sensitivity and working instrumentation. It does not prove the exact cause at an earlier screen time.

| Service | req/s | 5xx % | mean ms | p50 ms | p95 ms | p99 ms | CPU % | heap used/max % | heap bytes | uptime s |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| gateway | .38240 | 0 | 27.31 | 20.31 | 561.58 | 953.40 | .187 | 21.08 | 60260960 | 955.18 |
| user | .10492 | 0 | 36.60 | 8.12 | 209.60 | 220.88 | .037 | 19.89 | 56852128 | 956.72 |
| product | .09985 | 0 | 8.31 | 8.74 | 496.59 | 528.81 | .062 | 16.59 | 47425960 | 959.30 |
| order | .09127 | 0 | 13.43 | 14.37 | 500.05 | 529.50 | .150 | 20.11 | 57499728 | 956.55 |
| payment | .09216 | 0 | 10.07 | 11.38 | 320.73 | 350.47 | .162 | 15.99 | 45714880 | 955.75 |

The later saved idle report showed zero requests and absent latency. Percentiles are histogram estimates with low volume. The revised verifier waits 12 seconds after successful normal traffic, evaluates direct queries at one timestamp and records backend samples separately. Backend collection uses a 15-second fixed delay plus sampling time. A browser cache can also lag by 20 seconds. Refresh before comparing.

## Logs, traces and proxy

Spring writes Logstash JSON under /logs/<service>.log. Alloy discovers /logs/*.log on the shared read-only mount and forwards original lines to Loki. No Alloy timestamp parser is configured. Loki queries use nanoseconds, the browser prefers @timestamp and falls back to ingestion time. The saved Grafana datasource query found six filename values and a stream matching {job="commerce",filename="/logs/product-service.log"}. The backend returned one stream and the browser showed 0 filtered versus 100 unfiltered lines. This supports filtering and sample limits. It does not demonstrate broken ingestion. WARN, ERROR and FATAL survive the routine filter. Search covers raw event, message, trace, span and correlation. Upstream connection errors map to 502 separately from empty arrays.

Application names follow APP. OTLP HTTP targets jaeger:4318/v1/traces at sampling probability 1.0. Gateway routing and the instrumented order RestClient carry request context. The saved 500 Jaeger candidates had zero recognized product GETs and the UI showed 0 filtered versus 100 including routine. Root operations classify probes, health checks, actuator, Prometheus and faults.refresh. Genuine business traces retain their children. Historical TEST_REPORT.md recorded 15 linked checkout traces. GET history does not exercise the checkout chain.

Use three-minute browsing to reduce displacement. The live verifier fixes start/end for direct Loki, Jaeger, authenticated API and the read-only browser network requests. It compares ingestion timestamps and trace IDs, checks CHILD_OF edges and rendered counts, and looks for a product log with correlation and matching trace. Loki uses Grafana's internal datasource proxy. No Loki host port is assumed. Windows are milliseconds on /ops/explore, converted to nanoseconds for Loki and microseconds for Jaeger. Empty results cannot prove ingestion. Direct versus proxy comparison on older deployed code may disagree because it ignores window parameters.

Nginx retains 127.0.0.11, 10-second validity, variable upstreams for /users/ and /ops/ and SPA fallback. The verifier reads nginx -T, tests both routes, checks image IDs against current local tags, probes dependencies from platform and runs pg_isready. Dynamic resolution across changed IPs still needs verification after an authorized deployment. PostgreSQL, model and log volumes remain untouched.

## ML and incidents

See [incident diagnostics](INCIDENT_DIAGNOSTICS.md) and [experiment evidence](EXPERIMENT_RESULTS.md). The fixed feature order is cpu, memory, latency, requests, errors, restarts, jvm, up, db_errors. Median imputation retains empty columns. No separate scaler is used. The forest uses negative decision_function and a strict comparison with the greater of the configured floor and chronological calibration maximum. Observed inputs now exclude non-model keys. Prediction responses identify imputed fields, idle/unknown traffic and startup context. The heuristic takes the largest component, including 0.70 when the forest flags an anomaly. This is neither a probability nor a feature attribution.

The 43 archived user baseline rows span roughly 0.160 to 0.240 req/s and 4.42 to 23.78 ms mean latency, with zero errors. The saved user traffic sample was 0.105 req/s and 36.60 ms. Idle and sparse samples therefore warrant investigation. Those rows are not linked to the reported high observations. Startup, imputation and distribution shift are possible explanations. No ground truth establishes a user-service false positive. The archived and newer user versions differ even though both show threshold 0.162012059417127. Prediction persistence compares level, anomaly flag and version, with periodic refresh by default every 300 seconds. Poll state resets at startup. A three-poll trained anomaly streak needs corroboration before an anomaly-led incident.

## Recovery and RCA changes

A mixed alert previously qualified for the availability shortcut whenever up was zero. The new classifier checks concurrent breaches and retains the opening error threshold for new alerts. Cluster events previously had no age limit. Only events from the affected service within five minutes now contribute. Repository deployment evidence excludes future timestamps and covers 15 minutes. Missing evidence and failed sources are recorded separately. Weighted evidence ranks symptoms. No matching rule yields zero and WAIT. The measured HTTP episode remains HTTP failures, 50 points, WAIT.

Recovery reads bypass shared cache and distinguish the global stop from stopped service policies. Missing metadata disables approval. Backend authorization checks the signed role and current account, global flags, Kubernetes namespace and deployment, pending state, age, policy, target/action, RCA, attempts and cooldown. An atomic conditional claim prevents duplicate execution. The approval path audits rejection reasons. Tests use fixtures and mocked readers only. Auto/manual report timings now require a matching action mode, healthy attributed rollback verification and episode. Unknown or naturally restored outcomes receive no autonomous credit.

## Phase 7 readiness

Keep GITHUB_REPO and GITHUB_TOKEN unset for this phase. Later use owner/repository without URL or .git suffix and an authorized read-only token for private repositories. The platform sends the Bearer scheme when configured. Grant repository metadata, Actions, contents and deployments read access. Configure only in the local secret environment. No workflow dispatch permission is needed. Connectivity to api.github.com and genuine workflow runs plus deployment/status records are prerequisites.

Github.java polls every 300 seconds. It reads up to three pages of 50 runs and three of 10 deployments, marks full final pages partial, keeps completed runs and inspects latest deployment status. The committer date comes from commits/{sha}. Missing dates are excluded from lead time. In 30 days build success uses completed runs, deployment frequency uses successes divided by 30, change failure uses failed/error deployment statuses, lead time uses valid successful status time minus commit time and recovery uses next success in the same environment. This recovery proxy is unrelated to incident resolution. Local pagination and invalid-repository fixtures passed. Authentication, SQL aggregates on live GitHub data, reruns, rate limits and completeness still require Phase 7 evidence.

## Files changed in this pass

- scripts/generate-normal-traffic.ps1, scripts/verify-live.ps1 and tests/verify-contracts.ps1
- platform-backend/src/main/java/lab/Decision.java and Ops.java, platform-backend/src/test/java/lab/IntegrationSafetyTest.java
- ml-service/app/main.py and ml-service/tests/test_provenance.py
- dashboard/src/common.tsx, main.tsx, views.tsx, telemetry.tsx, logFilters.ts, traceFilters.ts and outcome.ts, dashboard/tests/contracts.spec.ts and dashboard/verify-readonly.mjs
- README.md, TEST_REPORT.md, MANUAL_TEST_REPORT.md, TROUBLESHOOTING.md, PROJECT_COMPLETION_TRACKER.md, EXPERIMENT_RESULTS.md, DEPLOYMENT_GUIDE.md, LIVE_INTEGRATION_REPORT.md, INCIDENT_DIAGNOSTICS.md and KNOWN_ISSUES.md

The workspace began with untracked project files. Existing Phase 6 work included the scripts, window APIs, strict historical validation, approval gates and much of the dashboard integration. They were reviewed and retained. See the [deployment guide](DEPLOYMENT_GUIDE.md#phase-66-targeted-compose-update) for exact commands.


## Phase 6.10 | Live Jaeger comparison, 21 December 2026

This section supersedes the earlier pending deployment and localhost availability notes for the updated Windows images. The operator reported 14 running containers and upgraded backend, dashboard and ML images. Published HTTP services were reachable from the agent. The Docker CLI was unavailable here.

### Diagnosis

| Window end, epoch ms | Original direct / backend | Agent replay direct / backend |
|---|---|---|
| 1797818910105 | 236 / 243 | 243 / 243 |
| 1797819249174 | 239 / 243 | 243 / 243 |

The replays had identical unique IDs and no duplicate rows. A [fresh fixed-window probe](.verify/jaeger-probe-1797819497584.json) ending 1797819488018 reproduced the race. In UTC the direct read at 02:18:11.198 had 225 IDs. The backend at 02:18:12.793 had 228. Direct Jaeger at 02:18:14.396 and the backend at 02:18:15.969 both had those same 228. The additional IDs were ad3ffccca3b98ca776571f09fe83be10, 5d90fd4a68601230a483f071e64c184e and f8437a9818c48a0a2588045835d5786e. They included two faults.refresh tasks and a scrape trace. All three had spans starting before the fixed end.

The old verifier read direct Jaeger once near the current time and compared that snapshot to a later backend read after unrelated requests. A fixed event-time range can still acquire newly ingested traces. This is confirmed experimentally. The earlier reports saved only counts, so the individual missing IDs from those two runs cannot be recovered. The probe does not distinguish exporter batching from collector or storage visibility delay.

Ops.exploreWindow uses Sources.window when both timestamps are present. The minutes value bounds the allowed duration. It does not override startMs/endMs. The controller rejects a partial range. Sources.fetchTraces passes the query to Jaeger, extracts the data array and applies no search, routine filter or response cache. The dashboard applies its filters separately. The observed totals were below 500. Ordering, duplicates, cache and conversion errors do not explain the reproduced increase.

### Verification changes

- scripts/verify-live.ps1 and new scripts/verification-helpers.ps1 share one product-service window. With normal traffic the end is captured immediately after the generator returns. The existing two-scrape wait also provides settling time. Without traffic the end is offset by the configurable settling delay. The default is eight seconds. The backend now receives minutes=3. Its fixed upstream limit is 500.
- The verifier performs up to four paired reads by default, 1.5 seconds apart. It requires two consecutive nonempty, untruncated, duplicate-free pairs with exactly the same unique IDs and span signatures. It retains all spans, including children extending outside the window. A target-service span must occur in the window. Signature comparison uses span ID, service, start, duration and operation, independent of ordering. Business parent-child verification still uses the full direct response.
- trace-comparison.json records both paths, UTC start and finish per request, raw and unique counts, duplicates, newly encountered IDs, direct-only and backend-only IDs, IDs lost from both, truncation flags and span differences. Previously observed IDs cannot simply disappear from both sides to produce a pass. No discrepancy tolerance is applied. A saturated limit is inconclusive and fails verification.
- Loki readiness records status, UTC, attempts and allow-listed response text in loki-readiness.csv. Internal platform curl is used with Docker. Otherwise the authenticated Grafana datasource proxy is checked. Up to Retries+2 attempts distinguish recovery from persistent HTTP or connectivity failure. Unrecognized bodies are withheld. An HTTP 200 must also contain ready.
- scripts/run-regression.ps1 now executes tests/trace-verification.ps1. The Java fixture is in platform-backend/src/test/java/lab/IntegrationSafetyTest.java. Production Java, the generator, dashboard, ML service and deployment files are unchanged. No image rebuild or container restart is required.

### Agent live results

[Run 074951](.verify/live-20261221-074951-407-9376/report.md) used the existing read-only generator. Login and all 60 reads returned HTTP 200. Each of the four GET paths received 15 requests. The window ending 1797819655101 returned 243 unique traces from each source on both attempts with no duplicates, missing IDs, truncation or differing span signatures. Gateway links appeared for product (15), users (17), orders (15) and payments (15). The window includes other requests. All 15 product reads correlated to Jaeger. Loki readiness through Grafana returned HTTP 200 ready on attempt one. Direct and backend logs matched at 63 lines. All 14 browser views passed with zero errors.

113 PASS, 0 FAIL, 11 BLOCKED, 1 SKIPPED, 1 NOT CONFIGURED. Six blocked checks require Docker access. The remaining five are active evaluations, one product version mismatch and four missing. The historical evaluation passed. Checkout was skipped and GitHub remained unconfigured. The verifier returns a nonzero status for blocked evidence even with no failures.

### Windows reproduction

```powershell
# Run from the repository root
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\verify-contracts.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\run-regression.ps1 -PythonBase "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\verify-live.ps1 -NormalTraffic -SettleSeconds 8 -TraceAttempts 4 -TimeoutSeconds 10 -Retries 1
$latest = Get-ChildItem .verify -Directory -Filter 'live-*' | Sort-Object LastWriteTime -Descending | Select-Object -First 1
Get-Content (Join-Path $latest.FullName 'report.md')
Get-Content (Join-Path $latest.FullName 'trace-comparison.json') -Raw | ConvertFrom-Json | Format-Table Attempt,DirectUnique,BackendUnique,Result
Import-Csv (Join-Path $latest.FullName 'loki-readiness.csv')
```

The agent used the accessible Python base at $HOME\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe with project packages. The normal traffic switch never requests checkout. The scripts do not modify deployment, policy or experiment configuration.


### Repeat run

[Run 123533](.verify/live-20261221-123533-794-14668/report.md) after regression returned the same 113 PASS, 0 FAIL, 11 BLOCKED, 1 SKIPPED and 1 NOT CONFIGURED. Window 1797836796123 had [166 direct and 166 backend IDs in both attempts](.verify/live-20261221-123533-794-14668/trace-comparison.json). All 60 GETs and login succeeded. All four gateway relationships passed, 15 product reads correlated, 47 log lines matched, [Loki returned HTTP 200 ready](.verify/live-20261221-123533-794-14668/loki-readiness.csv) and all 14 views passed. Counts vary between windows. Exact equality is required within each window.
