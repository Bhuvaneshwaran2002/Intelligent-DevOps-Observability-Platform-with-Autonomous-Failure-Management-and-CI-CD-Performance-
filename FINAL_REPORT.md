# Signal delivery report · 17 December 2026

## Release decision

The existing lab supports real traffic, tracing, incident management and a measured fault trial. The revised project builds and its UI was previewed against live services. **Do not present autonomous Kubernetes recovery, CI performance or comparative research as verified.** The Docker CLI was inaccessible from the editing session. The deployed platform, dashboard and ML images are still the prior versions. Follow [the existing-lab update](SETUP_GUIDE.md) for a targeted rebuild. The operator reported 14 running containers. Container counts were not independently verified.

## Defects and corrections

| Finding | Evidence | Correction and verification |
|---|---|---|
| Infrastructure HTTP 500 | Authenticated reproduction and Loki NoSuchFileException at Cluster.request line 14 and Ops.infra line 47. Compose has no /var/run/secrets/kubernetes.io/serviceaccount/namespace | Runtime detection avoids opening credentials outside a pod. Scoped inventory and explicit partial status tested. The preview warns about the old endpoint and uses actual samples. Retest the live endpoint after rollout. |
| Four Critical incidents | The four original alerts all recorded up=0 within a second of each other. Startup is plausible but timing alone does not establish cause. | Added a 90-second process grace and consecutive-down confirmation. Original incident records remain. |
| Two incidents stuck pending | Old reconciliation required a positive request rate. Order and payment were up with no request samples. Four paid test orders cleared both on the live stack. | New idle reconciliation requires positive uptime for availability-only incidents. Action verification still needs successful traffic. Unit tests passed. |
| Empty latency, confusing units | No active business requests and probe-heavy telemetry | Added request load, ratios, readable byte units, seconds-to-ms conversion, timestamps, business percentiles and explicit empty states. Missing restart data in Compose remains unavailable. |
| Repetitive predictions | Previous sampler wrote every result each polling cycle | New code stores key signal changes or periodic snapshots. PREDICTION_INTERVAL_SECONDS defaults to 300 and is bounded to 60-86400. History supports 1-365 day visibility and pages. Existing records were preserved. This is not a deletion policy. |
| Empty model list | Live ML service had no persisted models | Five local forests trained and reloaded. The updated publisher is separate from live promotion. |
| WAIT in settings despite RESTART | Form used independent defaults | Bound controls to saved policy and service, explicit confirmation, validated threshold, role and protected account. Edge confirmed RESTART and stopped state. |
| Navigation and mobile glitches | Switching from a chart to logs passed an incompatible data shape. Narrowing the viewport could trap the menu. | Shape checks, view-specific loading and responsive menu controls. Retested desktop and mobile. |

## Actual workflow and data changes

The existing account was used without printing credentials. Work generated ordinary catalogue reads, simulated purchases, a disposable test customer and stock/payment history. The role test restored its temporary account to Viewer. Six services including the platform were up in Prometheus. All three Grafana datasource health checks returned OK and six dashboards were listed. A Jaeger query scoped to POST /orders yielded 15 multi-service traces. A fresh order matched a structured Loki record with trace, span and correlation IDs.

Exactly one approved 30-second HTTP error experiment ran on product-service. It generated incidents 5 and 6 (product and gateway). There were 60 observed HTTP 500s and 50 subsequent HTTP 200s. The controller detected the experiment after 24.03 s, recorded analysis after 25.53 s and recorded resolution after 87.54 s. RCA identified HTTP failures at 50 evidence points and recommended WAIT. Both verifications were unattributed. At the final check, zero open incidents and zero platform actions were reported. No recovery policy was modified or incident approved. No destructive database operation, GitHub push, external deployment or OpenTelemetry demo edit was performed.

## Training and research

Five services produced 43 healthy measured rows each. Each forest used 34 rows for fit and 9 for calibration. The revised FastAPI server was tested separately with saved artifacts and the pre-existing Compose backend continued to use its own heuristic. Seventeen independently labelled observation windows from one trial yielded 3 TP, 11 TN, 1 FP and 2 FN. Accuracy was 82.35%, precision 75%, recall 60%, F1 66.67%, FPR 8.33% and FNR 40%. The forest missed the peak sample. Overlapping windows and a single episode limit interpretation. See [methods, exclusions and data](EXPERIMENT_RESULTS.md).

## Files and tests

- Backend changes are in Infrastructure.java, Ops.java, Decision.java and Sources.java with DecisionTest.java and InfrastructureTest.java. Maven compile, Surefire and packaging succeeded after a Windows classpath workaround. Nine tests passed. Standard clean verification still needs the host.
- Dashboard changes are in src/main.tsx, src/views.tsx, src/style.css, package.json, Vite and Playwright configuration, review.mjs and tests. The TypeScript and production builds passed. The direct Edge review rendered all 14 pages, four mobile routes, CSV output and a [PDF](docs/experiments/http-1/dashboard.pdf). [Service Health](docs/screenshots/Service-Health.png), [Overview](docs/screenshots/Overview.png), [Infrastructure](docs/screenshots/Infrastructure.png), [RCA](docs/screenshots/Root-Cause-Analysis.png), [Reports](docs/screenshots/Reports.png), [Mobile](docs/screenshots/Mobile.png).
- ML and research changes include ml-service/app/main.py, scripts/baseline.py, fit_baseline.py, publish_baselines.py, train.py, experiments/http_trial.py, evaluate_http.py, tests/ml_http.py, observations.py and telemetry.py. Eight Pytest checks passed. Calibration metadata and raw evidence are in docs/experiments/http-1. Local binaries and detailed records in research-local are ignored.
- Updated all 15 project guides and reports. See [commands and outcomes](TEST_REPORT.md), [manual testing](MANUAL_TEST_REPORT.md) and [module-by-module status](PROJECT_COMPLETION_TRACKER.md).

## Remaining work and approvals

1. Rebuild platform, ml and dashboard, publish the measured baselines and verify /ops/infra and /ops/model on the host. No need to reinitialize the database or create a new project.
2. CI remains Unconfigured. Set an authorized repository and optional read-only token privately in .env. No actual pipeline measurements were available.
3. Free memory during checks was approximately 0.87-1.09 GiB. Run an isolated Kubernetes profile separately. No live cluster, rollback, scaling, native crash recovery or recovery attribution has been verified. Only the bounded demonstration revision is reversible, not arbitrary history.
4. Obtain new authorization before any more disruption. Seven scenarios, repeat trials, recovery policy writes, approval mode, autonomous actions and comparative manual/operator runs are outstanding. Full cluster-wide resource telemetry, external notifications, deletion retention, individual pod eviction and complete CI trends remain outside verified coverage.
5. Before GitHub publication review the uncommitted files and exported evidence for identifiers, run a clean dependency and secret scan, and validate the intended environment. No publication authorization was assumed.
