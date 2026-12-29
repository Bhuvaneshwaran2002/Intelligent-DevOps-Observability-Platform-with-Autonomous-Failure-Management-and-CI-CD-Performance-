# Demo security boundary

## Phase 7.4.1 security gates

Run 52270198016 recorded two security failures. The source scan stopped before producing a complete advisory result. The ML and dashboard scans completed and reported 133 HIGH or CRITICAL package findings in total. Image findings, incomplete Maven coverage and unavailable security infrastructure each block clearance. [Package decisions and vendor fix inventory](SECURITY_REMEDIATION_REPORT.md#phase-741--28-december-2026)

## Phase 7.4.4 Maven source scan

Run 52305304000 passed all three image gates. Its source scan stopped after Maven resolved dependencies and generated the offline tree. The workflow matched two HTTP 401 warnings for `/.meta/prefixes.txt` from repositories declared by `org.flywaydb:flyway-parent:12.4.0`. The security job now routes resolution through Maven Central. Its log check permits only the two exact historical prefix warnings and always honors Maven's exit status. Artifact or descriptor failures, an incomplete Trivy inventory, scanner errors and HIGH or CRITICAL findings block clearance. Hosted verification of this correction is pending.

## Review outcome and safe configuration

The demo credentials stayed local. Live checks rejected missing credentials, an invalid token, a wrong password, Viewer writes and an Engineer policy change. The seeded admin cannot be demoted through the role endpoint. Existing roles embedded in a JWT may remain valid until expiration. One disposable customer was temporarily assigned Engineer and then restored to Viewer. No recovery policy was changed.

To opt in to CI analytics privately edit the ignored .env file. Set GITHUB_REPO to the authorized owner/repository and use a fine-grained read-only token scoped to that repository if needed. Grant only required Actions, deployments and commit read access. Recreate platform alone. Do not paste tokens into the dashboard, command history, reports or Git. Local model endpoints are loopback-only with no separate authorization. Never load untrusted Joblib files.

Run only on a private local workstation or dedicated single-node test cluster. JWTs use shared HMAC signing material and expire in 30 minutes. Passwords use BCrypt. The UI holds tokens in memory. Browser requests use same-origin nginx or Vite proxies. No cross-origin allowlist is enabled. Role changes take effect on the next login or token expiry. All store customers can create their own simulated orders. Viewer restrictions apply to operational endpoints.

The operator can request approval, reset tests and stop recovery. Administrators manage users and replace policies. Live recovery also requires an explicit environment flag, a supported target and an enabled policy. The service account reads namespaced resources and patches only three named deployments and their scale subresources. It cannot delete pods or read Secrets. Kubernetes patch permission cannot constrain individual fields. Use an admission policy before any broader deployment. Scaling is bounded to three replicas. The optional deployment trial modifies only the observer.lab/fault pod-template annotation. Restoration checks service, namespace, deployment UID, template fingerprint, matching trial and optimistic resourceVersion. It does not restore unrelated images. A crash uses a one-shot database claim and exits just the opted-in container. Recovery stop does not cancel Kubernetes operations or block scheduled safety cleanup. Never mount a Docker socket.

Local ML training, metrics and tracing interfaces lack authentication. Keep loopback bindings and trusted model storage. Never load externally supplied Joblib artifacts. The shared PostgreSQL user has extensive privileges. There is no TLS, secret rotation service, immutable audit store, network policy or multi-tenant isolation. Public registration and a global gateway limit are suitable only for isolated testing. Logs and exported reports may contain personal identifiers. Keep the GitHub token read-only. Do not commit .env, login responses or populated Postman variables.


## Phase 7.5.3 | Public integration worktree

Read the [redacted audit](SECURITY_AUDIT_REPORT.md) and [pre-push checklist](PRE_PUSH_CHECKLIST.md). The publication preflight examines tracked, staged and untracked publishable content. Run it from the repository root with a local Python 3.12 interpreter. Run a trusted directory secret scan separately before publishing. Review images and reports manually. Never print expanded Compose configuration, authentication headers or access tokens into logs.

The new workflow uses read-only checkout, isolated test credentials, no deployment credentials and an Actions-only summary permission. Review fork workflow changes before allowing execution. Only anonymous XML results and masked offline preview failure images on trusted events are eligible for upload. Security scan outages remain blockers. No public security certification is claimed.


## Phase 7.2 security review, 22 December 2026

Public release is on hold. Run the [candidate and dependency checks](SECURITY_REMEDIATION_REPORT.md) from the integration worktree. Keep generated reports private. Review the unresolved Spring advisories and require fresh scans for the actual resolved artifacts. No scanner rule was disabled.
