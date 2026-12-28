# Troubleshooting

## Phase 5.1 · Blank dashboard after navigating to Service Health

If the address changes to `/service-health` but the heading disappears, inspect the first console exception and `#root` before changing timeouts. In the reproduced failure, Playwright and the browser console reported `TypeError: n is not a function` during React cleanup. The remaining hidden Recharts span containing 0 was a measurement element left after the app unmounted. The transition had no failed requests or HTTP errors.

In `dashboard/src/main.tsx`, keep the route scroll effect block-bodied so it returns undefined. Chromium can return a Promise from scrolling. Returning it from the effect makes React try to call it on the next route change.

```tsx
useEffect(() => {
  void window.scrollTo(0, 0)
}, [i])
```

From `dashboard`, run `npm.cmd run build` before `npm.cmd run test:browser`. The existing esbuild and CommonJS runner serves the production files in `dist` on port 4173. Failure diagnostics include the URL, DOM, console errors, page exceptions and network failures. If the heading remains visible but the inventory is unavailable, inspect the `services` array in `/ops/overview`. If a lazy module fails to download, check its asset request before using **Reload dashboard** and signing in again.

If `npm.cmd audit` reports an advisory endpoint error, the audit is incomplete. Run it again from the dashboard directory on a host with access to the npm registry. The restricted run on 20 December returned EACCES.

## Phase 5 · Regression and quality assurance · 18 December 2026

### Regression diagnostics

- If Windows blocks script files, use the process-scoped RemoteSigned invocation in [SETUP_GUIDE.md](SETUP_GUIDE.md). No machine-wide execution-policy change is needed.
- For missing main classes during Windows test compilation, leave -StandardMaven off. Supply -MavenRepo with the existing Maven cache. The workaround also requires the cached dependency plugin. The restricted host logged AccessDeniedException during javac archive cleanup despite exit 0. Require fresh compiled classes, successful Surefire exit and XML before accepting a pass. Never reuse an older target directory as evidence.
- If the project launcher reports “No Python at”, use -PythonBase with the matching Python 3.12 executable in the setup guide. It imports the project .venv packages first. The existing synthetic training test uses a temporary directory. Operational models remain untouched.
- If browser discovery stalls, use npm.cmd run test:static and npm.cmd run test:browser through run-tests.mjs. Check Chromium availability and port 4173. Do not run raw ESM TypeScript discovery or restore the diagnostic specs.
- A blocked stage has unknown case counts unless the test runner emitted results. Review the latest .verify/regression-*/report.md and stage logs. Earlier reports and known test totals are never substituted.
- With registry access, run the following read-only audit from the project root. Review the advisory ranges in [TEST_REPORT.md](TEST_REPORT.md), select compatible versions, verify the dependency tree and lockfile and rerun the script after changes. Keep Vite bound to loopback. Do not expose the development server.

```powershell
Push-Location dashboard
try {
  npm.cmd audit --json
  npm.cmd ls vite @playwright/test playwright react-router-dom react-router @remix-run/router postcss
} finally {
  Pop-Location
}
```

---

## Reproduced issues

- Infrastructure HTTP 500 in Compose was traced to NoSuchFileException at Cluster.request while reading the service-account namespace. Rebuild platform and dashboard with the targeted update. Do not copy a kubeconfig or mount administrator credentials into Compose.
- Healthy order and payment services stayed pending because the old code required positive request rates. Four ordinary test orders cleared them. The new code separates availability-only resolution from request-path and action verification.
- A zero business rate is expected at idle. Latency distributions need business requests. Search Jaeger by the operation http post /orders to avoid probe-dominated results.
- Vite uses native config loading to avoid an esbuild parent-directory permission failure. On Windows, use npm.cmd run build. Use a new writable --basetemp path if pytest cannot access an older test directory.
- If a model is absent after updating the application, check the calibration field at /model-info and run the baseline publisher. No stored model files are committed.

- Maven missing from PATH — use the Program Files path in SETUP_GUIDE.md. If the local repository resolves to $HOME\.m2, supply "-Dmaven.repo.local=$HOME\.m2\repository". Offline mode cannot resolve absent artifacts.
- ENOTCACHED or missing Python modules — use an authorized environment with registry access. When access to the original caches is denied, try npm.cmd ping --cache "$env:TEMP\observer-npm" and mvn.cmd "-Dmaven.repo.local=$env:TEMP\observer-m2" -B -f platform-backend verify. Writable caches do not grant network access. Run the native dependency checks before launching services.
- Docker CLI unavailable — check Docker Desktop installation and PATH. A client version alone does not verify the engine. Require a Server section from docker version.
- Empty dashboard — inspect docker compose ps and docker compose logs --tail 80 platform. Check Prometheus targets and Java health endpoints. Confirm simulated traffic and wait for a full one-minute window.
- Missing logs — verify Alloy can read /logs/*.log and Loki is ready. For traces, inspect the Jaeger service list after an order. Empty ML results require baseline training.
- Recovery stays pending — inspect mode, stopped flag, cluster credentials, attempt history and RECOVERY_ENABLED. Compose is intentionally dry-run. A workload restart cannot clear a database-backed simulation until expiry or reset.
- GitHub unavailable — verify owner/repository syntax, API access and token scope. A repository with workflows may still have no deployment records.
- Cluster unavailable — check kubectl config current-context, kubectl cluster-info and local Kubernetes enablement. Never switch to a production context for this demo.


## Phase 6.6 | Runtime triage

- UP with blank rates can mean that no business counter has appeared. Flat counters give zero and undefined latency. Run the [normal traffic check](DEPLOYMENT_GUIDE.md#phase-66-targeted-compose-update) and refresh after two scrapes and a backend poll. A sign-in exercises only gateway and users.
- Empty filtered results can reflect 100 recent Loki lines or 500 Jaeger candidates dominated by probes. Include routine data, clear severity/search and use three-minute windows. Compare the product filename and job to actual Loki labels. A 502 means the upstream query failed.
- On proxy errors check `docker compose exec -T dashboard nginx -t`, the dashboard network and the live report. Both variable proxy routes use embedded Docker DNS. Do not hard-code service IPs.
- BLOCKED means evidence could not be collected. Check Docker Desktop, loopback access and the local administrator configuration privately. GitHub is NOT CONFIGURED only when its API reports that state.
- Do not close an old incident by age. Compare the opening snapshot, 2xx evidence, current errors, latency, policy and verification in [incident diagnostics](INCIDENT_DIAGNOSTICS.md).
- Version mismatch is expected for the current product model. Use the historical export. Never copy an evaluation into a different model version or change the threshold to silence 0.70 predictions.


## Phase 7.5.3 | Pipeline triage

- Missing workflow in Actions can mean the local branch has not been published. Manual dispatch also needs a version on the default branch. Do not create a duplicate workflow.
- Missing Java symbols during Windows test compilation can be a restricted directory-classpath issue. Confirm Java 21 and Maven cache location, then compare the archive-based local regression to standard Maven verify on an unrestricted host. A passing workaround does not certify the hosted build.
- Missing Python packages require a clean 3.12 environment, installation of ml-service/requirements.txt and pip check. Run from the root with ml-service on PYTHONPATH. Use an isolated model directory.
- Evidence mismatch requires checking both copies, Git attributes and the pinned manifest. Never normalize source CSV data or edit hashes to clear a test.
- A browser launch error requires the Chromium build paired with the locked Playwright package. Hosted Linux installs system dependencies. Leave page-error assertions and timeouts intact.
- If the Docker job fails, check its project guard, service status, database readiness and the first failing probe. Do not rerun the integration helper on a workstation or print the generated environment. Helm must render only in observer-demo. No kubeconfig is needed.
- Missing summary counts indicate unavailable or incomplete reports. Check named artifact steps. Registry failures, missing scanners and advisory database download failures require a later scan. Keep high and critical findings visible.
- Unconfigured, access-limited or partial GitHub sync has no complete 30-day summary. A successful workflow cannot supply deployment frequency or recovery time. Review [analytics prerequisites](GITHUB_SETUP_GUIDE.md).
