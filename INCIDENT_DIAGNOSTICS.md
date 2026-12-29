# Incident diagnostics | 21 December 2026

The operator saw three RECOVERY_PENDING records after roughly 4,450 minutes. The later local report [.verify/live-20261220-232107-857-864/report.md](.verify/live-20261220-232107-857-864/report.md) records the following results. These files are local and ignored by Git. A fresh database read was unavailable.

| Incident | Service | Last saved state | Verification record | Earlier traffic snapshot, requests/s and mean latency |
|---|---|---|---|---|
| 7 | order-service | RESOLVED | healthy true, attributed false | 0.09127, 13.43 ms |
| 10 | payment-service | RESOLVED | healthy true, attributed false | 0.09216, 10.07 ms |
| 11 | product-service | RESOLVED | healthy true, attributed false | 0.09985, 8.31 ms |

All three had up=1 and zero measured 5xx ratio in .verify/traffic-metrics.csv. The traffic CSV shows 15 HTTP 200 responses on each of GET /orders, /payments and /products. Order and payment history reads do not exercise checkout. Product listing does not establish stock mutation or payment health. The snapshot is separate from each verification record. The report does not establish which poll resolved any incident. No autonomous credit is justified. Incidents 8 and 15 were reported resolved by the operator.

## Why the earlier pending state cannot be reconstructed exactly

The preserved signals.json contains startup alerts 1 through 4 only. For each of 7, 10 and 11 the original trigger, threshold at opening, anomaly score, model version at opening, missing fields, per-incident recommendation, action history and complete closing sample are absent from the saved report. The December 20 policies were stopped DRY_RUN with RESTART selected. Neither current policy nor model metadata establishes conditions at opening. No historical row was edited. The later report supersedes the pending screenshot as the latest available evidence.

The user-service risk observations are service-level records. They are not opening alerts for these three incidents. A 0.70 heuristic signal alone cannot identify an incident cause.

## Reconciliation after the source changes

A healthy idle scrape with positive uptime qualifies only for availability-only natural restoration. Opening errors above the stored threshold, slow responses, resource breaches or restarts disqualify this shortcut. New alerts capture the policy threshold. Older alerts fall back to the current threshold. Mixed and business incidents require up, finite positive non-actuator rate, positive 2xx rate, finite mean latency from 0 to 1 second and measured zero 5xx ratio, with no current breach. Idle windows can therefore keep an incident open indefinitely. These are service-wide criteria and cannot certify the exact failing URL.

VERIFYING additionally needs deployment generation, desired/updated/available replica agreement and a direct health response. Rollback attribution needs an independently recorded reverted trial. Confirmation gates remain two down polls after the platform warm-up and three anomalous polls with corroboration. Missing core samples reset streaks. The single-active-incident database index remains intact. Age never establishes recovery.

Run scripts/verify-live.ps1 -NormalTraffic after deployment. It summarizes the latest 100 records per history table including alerts, linked anomaly detections, RCA, actions and verification. Follow older records in the paged incident and audit views. An absent record on a page is unknown. Do not use an approval, time-based closure or database edits to reconcile missing evidence.
