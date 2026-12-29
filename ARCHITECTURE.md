# Architecture

## Evidence and runtime boundaries

The control plane determines cluster mode from in-cluster environment markers before reading the service account. Compose returns a service snapshot. Cluster mode lists only namespace-scoped pods and deployments and derives the observed hosting nodes from pod assignments. A denied or missing API gives an explicit partial or unavailable result. No cluster-admin API is needed.

New unavailable-instance incidents require two consecutive failed observations and 90 seconds of process age. A healthy scrape plus process uptime can close a prior availability-only incident without business traffic, unless verifying an action. Application faults and explicit verification require request observations, latency and zero observed errors. This distinguishes an idle service from proof that a failed request path is restored. The in-memory polling state resets with a platform restart. Historical records are retained.

The store and control plane run in separate processes from the same image. Gateway validation and role checks run again in the receiving service. The platform samples telemetry at a fixed delay of 15 seconds after each pass. API latency, scrape windows and failed integrations increase the effective interval. PostgreSQL keeps structured decisions and samples attached to predictions, while telemetry systems keep raw data.

```mermaid
flowchart LR
  Browser --> Nginx --> Platform
  Nginx --> Gateway
  Gateway --> Users & Products & Orders & Payments
  Orders --> Products & Payments
  Platform --> PostgreSQL & Prometheus & Loki & Jaeger & FastAPI & GitHub
  Platform -->|guarded patch| Kubernetes
  Prometheus -->|scrape| Gateway & Users & Products & Payments & Orders
  Orders -->|OTLP| Jaeger
  Alloy -->|JSON files| Loki
  Grafana --> Prometheus & Loki & Jaeger
```

## Request sequence

```mermaid
sequenceDiagram
 participant Client
 participant Gateway
 participant Order
 participant Product
 participant Payment
 participant DB
 Client->>Gateway: POST /orders with JWT
 Gateway->>Order: Forward request
 Order->>Product: Check product
 Order->>DB: Create pending order
 Order->>Payment: Simulate payment
 Payment->>DB: Lock order and atomically consume stock on success
 DB-->>Payment: Commit status and payment
 Payment-->>Client: Result via order and gateway
```

## Incident workflow

```mermaid
stateDiagram-v2
 [*] --> DETECTED
 DETECTED --> ANALYSING
 ANALYSING --> ROOT_CAUSE_IDENTIFIED
 ROOT_CAUSE_IDENTIFIED --> RECOVERY_PENDING
 RECOVERY_PENDING --> RECOVERY_IN_PROGRESS
 RECOVERY_IN_PROGRESS --> VERIFYING
 VERIFYING --> RESOLVED
 VERIFYING --> RECOVERY_FAILED
 RECOVERY_FAILED --> RECOVERY_PENDING
 RECOVERY_FAILED --> ESCALATED
 RECOVERY_PENDING --> RESOLVED: natural recovery
```

Evidence scores are ordinal weights. Database signatures score 85, memory pressure 80, CPU over 85% scores 75, unavailability 70, latency above 0.8 seconds scores 60, downstream signals 55, error ratio over 10% scores 50 and a recent deployment 40. Source matches are approximate. Restart deltas score 90 and an error-tagged span belonging to a declared dependency scores 85. Evidence records trace ID, affected peer and log correlation when available. The algorithm does not prove causation. A policy selects an action independently of the ranked suggestion. Two attempts per incident and a 120-second service cooldown limit repetition. A single platform replica is required for the in-process synchronization model.
