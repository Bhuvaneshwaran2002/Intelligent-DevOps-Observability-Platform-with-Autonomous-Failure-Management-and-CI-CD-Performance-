# Relational storage

## Reconciliation and historical data

No schema or destructive data operation was required in this pass. Availability-only reconciliation checks original alerts by incident ID. Zero lifetime counts come from PostgreSQL rather than a historical page length. Verification rows are excluded from the rollback ratio unless both attributed is true and source is PLATFORM_ROLLBACK. The reporting date filter operates on a selected page. The prediction history API limits visibility by a configurable day window and deduplicates new observations. It never purges existing rows.

V2__trials.sql links experiments to incidents and stores revision identity, patch and attribution metadata. The initial migration at platform-backend/src/main/resources/db/migration/V1__schema.sql defines the schema. All roles and services are seeded. Shared relational tables make the single-node lab easy to inspect. Dependencies are currently comma-separated metadata and evidence is JSONB. Foreign keys enforce principal ownership. One payment per order plus SELECT FOR UPDATE protects the transaction. A downstream outage can leave a pending order for later payment.

```mermaid
erDiagram
 roles ||--o{ users : grants
 users ||--o{ orders : owns
 products ||--o{ orders : supplies
 orders ||--o| payments : charges
 users ||--o{ payments : owns
 services ||--|| recovery_policies : configures
 services ||--o{ experiment_results : tests
 services ||--o{ incidents : affects
 incidents ||--o{ alerts : raises
 incidents ||--o{ anomaly_detections : records
 incidents ||--o{ root_cause_analyses : explains
 incidents ||--o{ recovery_actions : attempts
 incidents ||--o{ verification_results : verifies
 incidents o|--o{ notifications : informs
 incidents o|--o{ audit_logs : tracks
 services ||--o{ failure_predictions : scores
```

Partial unique indexes prevent overlapping open incidents and active simulations per service. Timestamp indexes support event history. Pipeline runs and deployments deduplicate by provider URL. The Spring Data repository counts open incidents, while JDBC handles transactions, projections and JSONB. The design needs data-retention jobs and more normalized deployment associations before long-term use.
