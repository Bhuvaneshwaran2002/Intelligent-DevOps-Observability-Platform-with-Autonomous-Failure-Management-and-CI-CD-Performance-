# HTTP API

## Updated contracts

- GET /ops/infra returns mode, status, message and samples. Kubernetes additionally reports namespace and authorized inventory arrays. Node names come from observed pods. A partial result is possible. No raw Kubernetes manifest, credentials or environment variables are returned.
- GET /ops/overview adds resolved, anomalies and recovery. The latter is the mean of attributed rollback verification outcomes or null without eligible observations. GET /ops/explore supports heap bytes and availability (mean of scrape-success samples over a trailing hour). Percentiles omit actuator routes in the revised backend.
- GET /ops/history/{table} accepts service and zero-based page. Prediction history also accepts days from 1 to 365, default 30. Pages contain up to 100 rows. GET /ops/model forwards model metadata and matching held-out evaluations.
- POST /ops/policy checks valid modes, actions and finite error thresholds between 0.01 and 1. Changes to the protected admin role or unknown account return conflict. A second active trial is refused. New simulation requests require operator authorization and separate approval for live disruption.

Use JSON. Log in through port 8080 and send Authorization Bearer with the returned token. Swagger on port 8081 describes the platform. Route definitions for commerce live in Commerce.java. Prices are integer minor units and each order requests one item.

| Method and path | Input or result |
|---|---|
| POST /users/register and /users/login | {"name":"example","password":"<local password>"} with 10–64 characters. Registration grants Viewer. |
| GET or PUT /users/me | Current profile or replacement profile text |
| GET /products?search=term and /products/{id} | Stock, price and catalog details |
| POST /products and PUT /products/{id}?stock=4 | Administrator creates with name, price and stock or adjusts stock |
| POST /orders?product=1&decline=false | Calls catalog then simulated payment |
| POST /payments/{orderId}?decline=true | Process owner's pending order |
| GET /orders and /payments | Latest 100 owned records including status |
| GET /ops/overview, /ops/model, /ops/infra, /ops/github | Service sample, model, cluster or CI snapshot |
| GET /ops/explore?service=product-service&metric=cpu&minutes=60 | Range 1–1440 minutes. Use logs, traces, cpu, memory, latency, errors, requests, jvm, up, uptime, connections, restarts, p50, p95 or p99 |
| GET /ops/history/{table}?page=0 | 100 records per page. Allowlist in Ops.tables |
| GET /ops/users and POST /ops/role?id=2&role=Viewer | Administrator user management |
| POST /ops/policy | {"service":"product-service","mode":"DRY_RUN","action":"WAIT","threshold":0.15,"stopped":true,"notifications":true} |
| POST /ops/simulate?service=product-service&kind=ERROR&duration=60 | Bounded injection from 5 to 120 seconds. CRASH and DEPLOYMENT require 60-120 seconds and clusterFaults enabled. DOWNSTREAM requires order-service |
| POST /ops/reset?service=product-service | Stop a simulation |
| POST /ops/approve?id=1 and /ops/stop | Approval and emergency stop |

Authentication failures return 401, insufficient role 403, missing commerce row 404, conflicts 409, downstream errors 502. Some provider and invalid query errors remain generic. Import tests/observer.postman_collection.json locally, supply password privately, run login first and clear variables before exporting.

## CI calculations

The collector polls the latest 50 workflow runs and ten deployments every five minutes. Only completed workflows and deployments whose latest status is success, failure or error are stored. The observation window is the last 30 days by run start or deployment status time. Missing records produce nulls.

- Build success and failure ratios divide counts of the corresponding conclusion by all completed runs. Cancelled runs count in the denominator. Every workflow is treated as a build proxy.
- Pipeline seconds per run are updated_at minus run_started_at. Build duration averages these differences.
- Deployment frequency divides successful deployments by 30 days. Success ratio divides successes by terminal deployments. Change failure is a proxy using failed or errored deployments divided by terminal deployments. It misses post-release regressions.
- Failed deployment recovery seconds average time from failure to the next success in that environment. Unrecovered failures are excluded.
- Lead time averages successful deployment status time minus the matching SHA committer timestamp, excluding missing and negative intervals. This is a commit-to-release proxy. The backend returns lead_seconds as null without matching records. Ingestion is bounded and does not backfill all history. No deployment is inferred from a successful build.
