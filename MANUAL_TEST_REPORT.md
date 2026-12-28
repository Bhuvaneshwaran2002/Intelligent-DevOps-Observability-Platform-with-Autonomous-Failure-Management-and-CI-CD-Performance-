# Manual and assisted test register

## Phase 5 · Regression and quality assurance · 18 December 2026

### Supplied Phase 4 Windows baseline

The user reported 62 passed and 0 failed across the latest respective runs. DecisionTest passed 12/12, InfrastructureTest 4/4, SourcesTest 7/7, Python ML 20/20, Node filters 4/4, static rendering and filters 9/9, and responsive Chromium 6/6. TypeScript and the Vite production build passed. Initial JavaScript was 194.69 kB, initial gzip 63.63 kB, largest chunk 407.16 kB and host build time 6.42 seconds. These counts exclude the separate login-only check and remain separate from the Phase 5 rerun.


### Phase 5 execution on Windows

The final local regression run returned exit code 0 with **76 passed, 0 failed, 0 skipped and 0 blocked stages**. Phase 6 was excluded. Java passed 27 (DecisionTest 14, InfrastructureTest 4, SourcesTest 9), Python passed 27 (22 ML, four deployment checks and one trial aggregation check), Node filters passed 4, static Playwright passed 12 and responsive Chromium passed 6. TypeScript and Vite passed. Vite reported 23.12 seconds in this environment, initial JS 194.69 kB, initial gzip 63.63 kB and largest chunk 407.16 kB.

The initial script run reported 75 passed and one failed and correctly returned 1. A new assertion expected an exact status matcher instead of PromQL's regex matcher for 5xx. The assertion was corrected. The final script also resolves the test classpath from the POM using the local Maven repository. The output is in .verify/regression-20261218-201213-181-24364/report.md. This is an ignored, machine-local artifact.


### Boundary of manual verification

The Phase 5 results above are automated. No authenticated live session, deployment, failure injection, policy edit, recovery execution, model rollout, migration or manual print action took place. The archived Chromium tests used intercepted requests at 1920×1080, 1366×768, 1024×768, 768×1024, 390×844 and 360×800. They checked navigation, overflow, controls, dialog dismissal, CSV data and PDF generation.

| Pending Phase 6 observation | Expected evidence |
|---|---|
| Sign in using separately provisioned roles | Login token and role agree, administrator-only listings stay restricted, expired sessions require sign-in |
| Compare existing service metrics with Prometheus and Grafana | Matching service identities, sample times, rates and units |
| Review existing logs and Jaeger traces | Matching timestamps, correlation IDs, trace hierarchy and routine filtering |
| Inspect resolved and pending records | Natural resolution appears separately from verified rollback. Dry-run and stopped states remain visible |
| Compare stored model and evaluation | Matching service, model version, threshold and evidence hash. Unavailable states retain their explanation |
| Download current report and inspect native print preview | Filtered records and evaluation provenance agree with the visible report |

Automated checks and manual checks must be reported separately. Live tests were listed only. See [TEST_REPORT.md](TEST_REPORT.md) for compatibility and dependency findings.

---

Each row records the module, prerequisites, data, procedure, expected behavior, observed outcome and retest disposition. P0 blocks integrated acceptance. P1 denotes an important functional gap. P2 covers narrower coverage gaps.

| Case / module | Preconditions, steps and data | Expected | Observed | Status | Defect / severity / priority | Retest |
|---|---|---|---|---|---|---|
| INF01 Inventory | Compose admin, GET /ops/infra, inspect Loki exception | No cluster file needed | Live 500, missing namespace file | Fail | D01 high P0 | Patched MockMvc passed, live pending |
| INF02 Inventory | Run simulated missing mount and denied deployment tests | Explicit unavailable state and safe fields | No stack details returned, partial inventory retained | Pass | D01 high P0 | Unit regression passed |
| OBS01 Overview | Open dashboard, compare service count against authenticated API | Five reporting | Five healthy, zero active after test | Pass | None | Preview checked |
| OBS02 Metrics | Compare before traffic with paid orders and catalogue load | Requests and finite latency | Order rate 0.0673/s and mean 51.78 ms in a sampled window | Pass | None | 60-minute selector check |
| OBS03 Logs | Send fresh correlation ID, search order logs | Trace, span and correlation populated | Lengths 32, 16 and 36, trace matched | Pass | None | Confirmed on live order |
| OBS04 Tracing | Query http post /orders in Jaeger | Cross-service flow | 15 of 15 sampled traces spanned four services | Pass | None | Direct query checked |
| UI01 Routes | Built preview with Edge, visit 14 links | No crash or document overflow | Initial log view TypeError fixed, all routes render | Pass | D02 high P1 | Desktop repeated |
| UI02 Responsive | Resize to 390 px and switch views | Accessible links and no horizontal page overflow | Four routes fit after sidebar fix | Pass | D03 medium P1 | Repeated |
| UI03 Settings | Switch service selections and inspect defaults | Match stored mode and action | Product RESTART and stopped controls matched | Pass | D04 high P1 | No write performed |
| SEC01 Auth | Login, invalid credential, malformed JWT and unauthenticated call | Valid token, invalid calls 401 | API suite passed | Pass | None | Live |
| SEC02 Roles | Viewer product write, operator config and invalid target | 403 for forbidden writes, 400 for invalid target | API suite passed | Pass | None | Temporary account restored |
| SEC03 Expiry | Hold session over 30 min | Old token rejected | Not attempted | Blocked | C01 medium P2 | Pending |
| INC01 Reconcile | Two pending availability incidents, send four paid orders | Close without false attribution | Both resolved, zero recovery actions | Pass | D05 high P1 | Idle path unit tested separately |
| INC02 Startup | Inject mock up values in unit tests | Require grace and consecutive failures | Guards passed, historic cause unproven | Pass | D06 medium P1 | Live restart pending |
| ML01 Baseline | Healthy traffic, 43 samples per service | Fit, persist and reload models | Five measured local models | Pass | None | Offline predictions verified |
| ML02 Evaluation | Approved trial and independent probe labels | Count every selected window | 3 TP, 11 TN, 1 FP, 2 FN | Pass | Model performance limited | Replication pending |
| SIM01 Error | Stopped policies, one approved 30-second product error trial | HTTP errors, alert, analysis, reset | 60 failures then 50 successes, incidents 5 and 6 | Pass | None | No repetition authorized |
| SIM02 Others | CPU, memory, crash, latency, database, downstream, deployment | Bounded and resettable | No additional approval | Blocked | C02 high P0 | Pending |
| REC01 Native | Review verification after reset | Exclude natural restoration | Both verification rows unattributed | Pass | None | Confirmed |
| REC02 Live | Authorized isolated cluster, compare manual and automatic actions | Safe restart, scale, rollback and audit | No mutation performed | Blocked | C03 critical P0 | Approval and resources required |
| REP01 Export | Reports, CSV download, browser PDF | Download and printable pages | CSV produced, PDF saved | Pass | None | Browser review |
| CI01 History | Authorized GitHub source | Calculate from actual deployments | Unconfigured | Blocked | C04 medium P1 | Configure privately |


## Phase 6.6 | 21 December 2026

The operator verified all 14 live routes before this pass. The saved December 20 browser check counted 100 routine-inclusive product lines and 100 routine-inclusive traces, with zero visible after filtering. The agent reviewed the 14 page implementations and ran isolated Playwright previews at 1920x1080, 1366x768, 1024x768, 768x1024, 390x844 and 360x800. Ten browser tests passed, including stopped approval and historical downloads on AI Predictions and Reports. No new live browser or physical print review was possible.

After [deployment](DEPLOYMENT_GUIDE.md#phase-66-targeted-compose-update), record results separately.

1. Compare Overview, Service Health, Infrastructure and Metrics Explorer while idle and after traffic. Check missing versus zero, units, time ranges, refresh and stale reads.
2. Compare Log Explorer and Distributed Tracing to fixed-window diagnostics. Toggle routine visibility, search an observed ID, expand a waterfall and compare parent links and durations. Inspect genuine errors only if present.
3. Inspect AI Predictions, Incidents, Root Cause Analysis and Recovery. Confirm active versus archived evaluations, missing evidence, durations, WAIT and disabled controls. Do not approve or change anything.
4. Check CI/CD Analytics remains unconfigured, Failure Simulation is view-only during review, Reports CSV and print preview preserve the measured episode and Settings matches saved policy. Do not start a trial.
5. Record any console error, clipped table, missing page or mismatch in the host report. Browser fixtures do not certify live behavior.
