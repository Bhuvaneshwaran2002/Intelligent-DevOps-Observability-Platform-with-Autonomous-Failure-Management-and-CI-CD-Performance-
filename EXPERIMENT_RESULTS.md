# Experimental evidence

## Live Compose HTTP fault, 17 December 2026

One authorized trial targeted product-service with a 30-second HTTP error. All five recovery policies were stopped in DRY_RUN. Only the ordinary simulated store was exercised. No Kubernetes workload was changed. The old backend detected the event from its configured telemetry thresholds, not from the locally fitted model.

| Event | UTC | Elapsed from recorded start |
|---|---|---:|
| Experiment 1 created | 13:30:55.067 | 0 s |
| Detection recorded | 13:31:19.097 | 24.03 s |
| RCA recorded | 13:31:20.594 | 25.53 s |
| Reset recorded by client | 13:31:25.042 | 29.97 s |
| Resolution recorded | 13:32:22.605 | 87.54 s |

The controller recorded incident 5 for product-service and a related incident 6 for api-gateway. Both resolved without a recovery action. RCA ranked HTTP failures at 50 evidence points and recommended WAIT. The detection snapshot measured an error ratio of approximately 0.8703. This describes the failure symptom. It does not prove an underlying infrastructure cause.

The client observed 60 HTTP 500s during injection and 50 HTTP 200s after reset. The probe fraction 50/110 is **not time availability**. Probes ran at different frequencies during and after injection. Rolling telemetry windows and polling delayed incident closure. The 87.54 seconds measure time to recorded resolution, not the exact outage duration and not autonomous MTTR. There were zero platform actions, so a recovery success percentage is undefined.

![Measured HTTP error timeline](docs/experiments/http-1/timeline.svg)

[Probe CSV](docs/experiments/http-1/probes.csv) ? [Telemetry, labels and scores](docs/experiments/http-1/samples.csv) ? [Trial summary](docs/experiments/http-1/evaluation.json) ? [Prometheus and trace checks](docs/experiments/http-1/signals.json)

### Offline inference against measured live observations

The product-service forest was fitted before the injection using 34 earlier rows and nine separate calibration rows. Its version is 2026-12-17T13:29:22.995734+00:00. The threshold was 0.136303768735075. The scoring script used the persisted model after the trial. There was no retraining on the fault. Independent HTTP responses supplied the labels. Observations were taken every five seconds. A failure label required an all-500 preceding five-second probe interval fully inside the trial. A healthy label required all 200 responses and at least 35 seconds since reset to let the 30-second feature window clear. All 32 telemetry rows are retained. The 15 unlabelled rows are outside these definitions.

| Actual / predicted | Anomaly | Normal |
|---|---:|---:|
| Fault | 3 | 2 |
| Healthy | 1 | 11 |

| Metric | Calculation | Result |
|---|---|---:|
| Accuracy | 14/17 | 82.35% |
| Precision | 3/4 | 75.00% |
| Recall | 3/5 | 60.00% |
| F1 | 6/9 | 66.67% |
| False positive rate | 1/12 | 8.33% |
| False negative rate | 2/5 | 40.00% |

There is one independent episode. Rolling feature windows overlap. The load schedule changes at reset and the active baseline is short. The model missed the peak error observation, which the heuristic classified Critical. This is exploratory evidence of incomplete detection, not an estimate for new deployments. No further fault or control arm has been authorized. Before and after comparisons use the raw observations only. No reliability improvement is claimed.

## Executed transport smoke test

Ten consecutive trials used a Java 21 HTTP server bound to a random loopback port. Each trial checked a 200 baseline, set an in-process failure flag, timed a 503 request and Decision.rank classification, cleared the flag directly and timed verification by a 200 request. System.nanoTime measured elapsed time. The first trial includes cold-start overhead. No trial was discarded.

| Observation | Measured |
|---|---:|
| Completed 200 → 503 → 200 sequences | 10 of 10 |
| Mean from injection to classification | 4.310 ms |
| Mean from injection through reset and verification | 7.507 ms |

[Raw CSV](docs/experiments/loopback.csv)

![Measured loopback timings](docs/experiments/loopback.svg)

```powershell
javac -d tests platform-backend/src/main/java/lab/Decision.java scripts/experiments/Loopback.java
java -cp tests lab.Loopback
python scripts/experiments/plot.py
```

These are same-process HTTP timings. The harness controls both the failure and reset, has no polling interval and does not execute the real recovery manager. These times cannot estimate platform MTTD or MTTR.

## Live deployment trial collector

No Kubernetes rollout comparison rows were collected in this session. The following commands are for a dedicated, explicitly enabled Kubernetes lab with local port forwards. Run product-service traffic continuously from a second terminal. Keep both arms identical in offered traffic and deployment version. Begin after at least one minute of healthy traffic. Use an operator observation marker in the manual arm, followed by Reset in the dashboard. The script prints the marker command. It never submits recovery approvals or changes policy.

```powershell
py -3.12 scripts/experiments/run_trial.py manual
py -3.12 scripts/experiments/run_trial.py automatic
py -3.12 scripts/experiments/summarize.py trial-data/trials.jsonl
```

Use DRY_RUN for manual trials. Use enabled AUTO with ROLLBACK for automatic trials and opt in through the secret as described in DEPLOYMENT_GUIDE.md. Alternate five pairs after full cooldown and clean baselines. Record unsuccessful launches separately. Injection request time precedes the first unhealthy pod. The collector measures request-to-detection, patch submission-to-acknowledgement and eventual observed verification. Automatic RCA time and independent manual detection are separate fields. Each observation window schedules 150 probes every two seconds. Missing probes count against availability. Successful trials require attribution, detection and verification. Review raw JSONL for clock skew, failed observations and expiry effects before comparison. The collector covers the bounded rollout scenario only. It cannot establish a blinded manual baseline because the operator knows when injection starts.

## Required comparative study — not tested

Manual versus automated intervention requires the working cluster, workload generator, trained model, telemetry providers, independent labels and a human operator. No comparative effect, time-based availability or live deployment change failure rate has been established. Classification below is for one independent fault period only.

For a future run use the same deployment digest, replicas, k6 load, fault strength and duration in both arms. Alternate order across repeated trials. Allow metrics to stabilize and clear cooldowns before each trial. Time-stamp injection, first detection, approval, action submission and first sustained health independently. Record expiries separately from action-mediated successes. Preserve aborted and censored trials. Export experiment_results, audit_logs, verification_results and failure_predictions from the same UTC interval.

Compute MTTD from detection minus onset and MTTR from verified health minus onset. Report undetected and unresolved counts separately. Divide verified intervention successes by attempts and successful probes by scheduled probes. Use an independently labelled window per service for the confusion matrix. Precision is TP/(TP+FP), recall TP/(TP+FN), F1 2TP/(2TP+FP+FN), accuracy (TP+TN)/total, FPR FP/(FP+TN) and FNR FN/(FN+TP). Leave zero denominators undefined. Plot CPU, memory, recovery timelines, classification performance and deployment trends only when the corresponding measurements exist.


## Phase 6.6 | Provenance review, 21 December 2026

The agent compared SHA-256 and byte equality for baseline.csv, probes.csv, samples.csv, evaluation.json and models.json in docs/experiments/http-1 and ml-service/data/experiments/http-1 against the unchanged manifest. All five matched. The historical product version is 2026-12-17T13:29:22.995734+00:00. The 17 labelled windows run from 13:31:05 to 13:33:00 UTC on 17 December. The reported active version 2026-12-17T15:20:40.876796+00:00 postdates every window. The local research copy also carries the historical version. Equal thresholds do not prove identical model bytes, disjoint training data or independence.

The archived product experiment http-1 recorded 3 TP, 11 TN, 1 FP and 2 FN. Accuracy 82.35%, precision 75%, recall 60%, F1 66.67%, FPR 8.33%, FNR 40%. One episode and potentially overlapping windows limit generalization. Trial 1 was a 30-second product-service HTTP ERROR. Detection 24.03 seconds, RCA 25.53 seconds, resolution from onset 87.54 seconds, autonomous actions 0. The resolution remains UNATTRIBUTED.

An exact active-model copy would still fail temporal validation here. No independent training manifest rules out overlap or selection leakage. Use a frozen identifiable model and independently labelled later windows with non-overlapping train/calibration/test data for future evaluation. No rescoring, training, artifact replacement or metric transfer occurred. Active product evaluation stays MISMATCHED_MODEL_VERSION and the other four MISSING based on the supplied deployment. See [integration report](LIVE_INTEGRATION_REPORT.md).
