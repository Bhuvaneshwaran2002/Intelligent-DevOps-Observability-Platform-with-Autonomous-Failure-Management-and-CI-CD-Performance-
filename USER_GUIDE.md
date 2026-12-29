# Demonstration walkthrough

## Reading this review

The infrastructure warning in the captured preview is deliberate. It identifies the prior image returning 500 while retaining service telemetry. Rebuild the platform to get its mode-aware status. Low risk is an observation, not a confirmed incident. The Settings form takes the current service policy from the server. The review confirmed RESTART and stopped, without submitting edits.

Service Health separates request metrics, runtime resources and dependencies. An em dash denotes an unavailable value. Log Explorer can hide routine scrapes without deleting them. Trace timelines show span timing and parent IDs. In Reports select dates in UTC and service, then download a filtered CSV or use Print / save PDF. Percentages and timing summaries are descriptive of the displayed records. A reset can restore traffic before the rolling detection window clears.

1. Sign in at localhost:3000 as admin. In Overview check whether services report samples. Unknown means no sample. Inspect Service Health and Metrics Explorer. CPU, heap and error values are fractions, latency is seconds, JVM usage is bytes.
2. Run tests/api.py to place paid and declined orders. Search for order-service in Jaeger. Compare the trace ID with JSON logs in Log Explorer. Check Grafana's six provisioned boards.
3. Start k6 traffic against product-service using the setup guide. For a normal baseline run scripts/train.py with the same password environment variable during sustained traffic for at least 14 minutes. Repeat k6 as necessary. Check model metadata before asserting anomaly detection.
4. In Settings review existing policies. The replacement form submits all values together. Keep DRY_RUN for Compose. Engineer accounts can request simulations and approve pending manual actions. Viewer accounts have read access to operational APIs.
5. In Failure Simulation choose product-service, ERROR, 90 seconds and confirm. Keep traffic running. Expect HTTP 500 responses, increased error ratio, an incident and a ranked hypothesis. Open Incidents, Root Cause Analysis and Recovery. Compare detection with experiment timestamps. Use Reset to stop injection early. Wait for the rolling rate window to clear.
6. CPU spins one thread for up to 350 ms per cycle, memory holds 32 MiB and latency delays requests by 1.5 seconds. ERROR returns 500. DOWNSTREAM on order-service and DATABASE use a refused loopback connection, leaving real dependencies intact. CRASH exits one selected container once. DEPLOYMENT triggers a template rollout whose new pods return 503 on application paths. Both cluster faults require explicit opt-in and at least 60 seconds. CPU and memory may stay below thresholds.
7. Emergency stop prevents new recovery calls and expires running simulations. Already submitted Kubernetes operations continue. Reports exports the filtered page to CSV. Inspect nested evidence using Inspect.
8. Set GITHUB_REPO to owner/repository in .env and optionally GITHUB_TOKEN with read access. Recreate the platform container. Wait up to five minutes. Keep a separate database per repository to avoid mixing historical samples.

See [desktop and mobile captures](docs/screenshots/).
