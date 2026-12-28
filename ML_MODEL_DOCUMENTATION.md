# Telemetry modelling

## Measured calibration and versioning

The revised trainer fits the first 80 percent of ordered rows and sets the threshold to the greater of the configured minimum and maximum calibration anomaly score. The client must supply chronological rows. Measured-normal requires up=1 and observed zero HTTP error ratio. Each training call atomically replaces the local service artifact and timestamps its version. Earlier evaluations are hidden when versions differ. Older artifacts without threshold metadata use the configured minimum.

On 17 December five services contributed 43 five-second observations each. Per service 34 went to training and 9 to calibration. See [model metadata](docs/experiments/http-1/models.json) and [baseline](docs/experiments/http-1/baseline.csv). The evaluation server ran separately on an ephemeral loopback socket with the revised FastAPI app and local models. Production Compose still needs the image update. No supervised failure predictor was fitted. The heuristic was Critical at peak error while the forest did not flag that sample.

The FastAPI process on port 8000 accepts POST /predict and /detect-anomaly with the same request shape.

```json
{"service":"product-service","features":{"cpu":0.2,"up":1}}
```

This example illustrates input only. Optional features include heap fraction memory, latency seconds, requests per second, errors fraction, restart count, JVM bytes and database error fraction. The platform lacks a database-error exporter. The cluster poller derives restart deltas from container statuses. Historical Prometheus restart queries still need kube-state-metrics. Invalid finite ranges are rejected. Median imputation fits only during training and retains entirely missing columns.

POST /train accepts source and samples, an array of 32–10000 single-service observations. Choose measured-normal, measured-mixed or synthetic explicitly. The pipeline uses 120 Isolation Forest trees, seed 42, automatic contamination and negative decision function as anomaly score. Values greater than ANOMALY_THRESHOLD (default zero) flag anomalies. UTC training timestamp versions each per-service Joblib file. GET /health, /model-info and /model-metrics expose metadata. Untrained services have null scores.

The heuristic takes the maximum of CPU, heap fraction, downtime indicator, restart count divided by five, three times error fraction, database error fraction, latency divided by two and 0.7 for an anomaly. Components cap at one. Medium starts at 0.35, High at 0.65 and Critical at 0.9. These scores are not probabilities or validated forecasts. scripts/train.py collects recent snapshots and may repeat samples if polling is slow. Check that the baseline is clean before use.

For evaluation split chronologically by whole trials. Train on earlier normal windows, choose thresholds on a separate validation range and freeze before later labelled faults. Count false negatives even when no incident opens. Do not label errors from the detector's own output. No fitted model or accuracy score ships with the repository.

POST /evaluate accepts a JSON array of samples with service, features, fault (strict boolean) and observed_at (timestamp with offset). Use at least two observations, both classes, a single service and strictly increasing times later than the model version. The endpoint persists the confusion counts and metrics. GET /model-metrics includes only evaluations matching the current model version. Labels are supplied by the experimenter and must be independent of predictions. Synthetic unit fixtures exercise the arithmetic only.
