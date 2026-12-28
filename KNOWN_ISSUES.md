# Known issues

## Phase 7.4.1 open blockers

The baseline dashboard has vendor fixes for all 80 reported rows. Debian supplied no fixed version in the baseline ML report for any of its 53 rows. Both runtime bases have changed. A Docker-capable verifier must establish the candidate digests, package versions, OS advisory counts and smoke-test results. Windows registry access and tool execution restrictions also block independent advisory and lint results in this session. The updated workflow still needs hosted verification. [Finding inventory](SECURITY_REMEDIATION_REPORT.md) · [Local results](TEST_REPORT.md)

## Phase 6.6

- Docker and all seven published endpoints were inaccessible to the agent. The operator baseline and older saved evidence do not certify the new images. Run the [deployment checks](DEPLOYMENT_GUIDE.md#phase-66-targeted-compose-update) on the Docker host.
- The saved traffic snapshot was collected during load. A post-run query after two scrapes, live proxy DNS refresh, direct/API/browser window agreement and current incident details remain outstanding. A fixed-window comparison requires the updated backend. No upstream was deliberately disconnected.
- Alloy forwards raw JSON with file labels. Loki uses ingestion time while the browser prefers event time. Backlog or clock skew can move displayed events outside a query window. Results are bounded to 100 log lines and 500 candidate traces per window, then 100 visible traces. Three-minute windows can still saturate. HTTP history reads do not prove checkout behavior.
- Memory is a JVM heap utilization ratio. Host/container memory and kube-state-metrics restart series are not guaranteed in Compose. A 5xx error ratio excludes 4xx. The positive 2xx guard protects against 4xx-only restoration.
- High user-service risk remains a possible false positive. Capture the prediction timestamp, score, threshold, feature quality and same-window business results before classifying it. No independent post-training labelled episode supports the active models.
- Only verified attributable rollbacks with matching mode and action records can contribute to manual or automatic timings. Incomplete pages may omit attribution. A WAIT recommendation cannot authorize action. Current RCA rules emit RESTART, SCALE or WAIT. No ranking authorizes ROLLBACK.
- GitHub is unconfigured. A failed deployment status is only a proxy for change failure. Polling is bounded, deployments are deduplicated by URL and later status changes or missing timestamps may require future reconciliation.
- Registry access blocked a current npm audit. Local Java compilation reported Windows archive-close access warnings despite successful fresh compilation and tests. Recheck on the unrestricted host. Browser fixtures are isolated from production.


## Phase 6.10 | Updated status

The December 21 live run supersedes the earlier HTTP-access limitation. Jaeger comparison passed after fixing the timing race. The two previous failing windows replayed at 243/243 each. The exact exporter or storage component responsible for the delay was not isolated. No original per-ID diff exists for the two pre-fix executions.

The agent could reach the services but lacked Docker CLI access. Six Docker-dependent checks remain blocked here. Loki returned HTTP 200 ready via Grafana. The platform-to-Loki curl route still needs host confirmation with the revised diagnostics. The previous temporary Loki failure had no saved status or body, so its specific cause remains unknown.

A limit of 500 can hide an incomplete result. The verifier fails on saturation, on persistent ID or span differences, or when the retry budget expires without two stable matches. Inspect trace-comparison.json before diagnosing ingestion loss. Active evaluations stay BLOCKED for five services, checkout SKIPPED and GitHub NOT CONFIGURED.


## Phase 7.2 security review, 22 December 2026

Boot 3.5 and Cloud 2025.0 have reached the end of open-source support. Two Spring MVC findings and a Gateway advisory require support or migration review. The upgraded Java tree is unverified. Starlette 1.11.2 warns about the httpx TestClient backend. The tests still run with httpx 0.28.1. Review a test-client migration before a future Starlette update. See the [security report](SECURITY_REMEDIATION_REPORT.md).
