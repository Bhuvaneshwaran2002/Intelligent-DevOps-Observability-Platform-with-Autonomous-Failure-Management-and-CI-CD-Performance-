# Signal CI Pipeline

## First hosted run and Phase 7.4.1

On 28 December 2026, Backend, Frontend, ML and deployment contracts, Chromium desktop and mobile, Verification contracts, Render isolated Helm chart, and Pipeline summary passed. Publication and dependency security and Docker build, integration and image scans failed. [First hosted run](https://github.com/Bhuvaneshwaran2002/Intelligent-DevOps-Observability-Platform-with-Autonomous-Failure-Management-and-CI-CD-Performance-/actions/runs/52270198016)

The security runner previously started without Java setup or the backend's Maven repository. Trivy fetched transitive POMs directly and stopped when Central rate-limited its IP. The security job now follows Backend, restores the same POM-keyed setup-java cache and fills missing artifacts through Maven. The Maven 3.9 native HTTP transport permits two retries, with a 60-second maximum server delay. A 1,800-second Retry-After exceeds that budget and fails the resolution step. After the cooldown a later authorized run can try again. The offline tree and scan use the populated local repository. Database updates retain their online defaults. [Maven Resolver 1.9 settings](https://maven.apache.org/resolver-archives/resolver-1.9.26/configuration.html)

Offline Trivy can omit unresolved packages. The coverage gate reads Maven's offline runtime tree and checks each group, artifact and version against the Trivy package inventory for the backend POM. Empty graphs, absent reports, missing coordinates, Maven descriptor warnings and scanner failures block the job. Runtime covers the compile and runtime scopes. Packaged JAR and final Java image scanning remain independent gates. [Trivy Java coverage](https://trivy.dev/docs/latest/guide/coverage/language/java/)

A rerun of the original SHA executes the original definitions. Verification of the edits requires a later authorized run on a revision containing them. [Windows verification](DEPLOYMENT_GUIDE.md#phase-741-isolated-verification)

The [workflow](.github/workflows/check.yml) runs on pushes to main and phase7-integration, pull requests targeting main and manual dispatch. A new run cancels an older run of the same workflow and ref. Images and services used for integration stay on the hosted runner.

## Nine jobs cover ten responsibilities

Build and API integration share an ephemeral Docker daemon. The remaining jobs can run in parallel until their dependencies are satisfied.

| Job | Minutes | Checks |
|---|---:|---|
| java | 20 | Temurin 21, Maven cache keyed on pom.xml, verify including package, expected Spring Boot JAR, Surefire and Trivy packaged dependencies |
| python | 15 | Python 3.12, declared requirements, pip check, ML, deployment, trial and historical provenance tests |
| ui | 15 | Node 24, npm ci, TypeScript, Vite, Node filters, static Playwright, high-severity npm audit |
| browser | 25 | Fresh lockfile install, Chromium with Linux dependencies, production preview, all 14 views at six sizes, session cancellation, navigation, lazy loading and error assertions |
| contracts | 8 | PowerShell Core runs offline generator and verification fixtures plus 16 trace and readiness cases |
| docker | 45 | Compose validation, three local image builds, Nginx syntax, guarded ephemeral API tests, monitoring and image scans |
| helm | 10 | Helm lint and offline rendering in observer-demo, namespace rejection, 14 deployment/service pairs, secret references and exact namespaced RBAC |
| security | 25 | Publication preflight, Gitleaks directory scan, actionlint, pip-audit and Trivy filesystem scan |
| summary | 5 | Prior job outcomes, available passed/reported counts, branch, SHA and completed job durations |

Docker waits for a successful Java package step and passing Python, browser and contracts jobs. This allows advisory findings to fail the workflow while retaining independent integration results. The frontend unit and security jobs are independent gates. The final job uses always() and reports missing data explicitly. A cancelled runner may never reach the summary.

## Isolation and diagnostics

[The CI wrapper](ci/compose.sh) checks GitHub-hosted Linux markers, numeric run identity and a runner-local engine. Never run it against a workstation. It uses a unique project name, an empty input env file and [CI overrides](ci/compose.json). ADMIN_PASSWORD, JWT_SECRET and DB_PASSWORD are randomly generated, masked before use and held for that job. No repository secret is required. EMERGENCY_STOP is true and RECOVERY_ENABLED, CLUSTER_FAULTS and SIMULATIONS are false. GITHUB_REPO and GITHUB_TOKEN are empty in the platform.

The guarded job starts PostgreSQL, six Java processes, ML, dashboard, Prometheus and Jaeger. Bounded probes check database readiness, health, UI, six scrape targets and trace service discovery. The existing API suite uses temporary CI customers, a test product, simulated local payment outcomes and authorization checks. It never runs against the Windows application. Diagnostics list services, states and health only. Cleanup targets the temporary run project, including its disposable storage. No image push is configured.

Current minimum counts are 50 Java, 30 Python, 4 Node, 14 static, 10 browser and 16 trace/readiness cases. Generator contracts run separately. The CommonJS/esbuild adapter remains in place. Raw Surefire and other reports stay on the runner. [The report converter](ci/results.py) emits anonymous case status and counts, excluding properties, paths, logs, messages and stack traces. Failed or skipped XML cases fail validation. Artifact retention is five days. Masked mock-preview screenshots are limited to failures outside pull requests. Live browser state, traces, credentials and production screenshots are excluded.

## Security and tool provenance

Default permission is contents read. Checkout credential persistence is disabled. The summary has actions read only and executes inline without checkout. It passes the ephemeral job token only to the duration lookup. No pull_request_target, write scope, user token or deployment credential is used. Branch text is passed through the environment and sanitized before display. Treat all contributions as untrusted and review workflow changes before allowing a fork run.

Action revisions are pinned to full commits from [checkout](https://github.com/actions/checkout/releases/tag/v7.0.1), [setup-java](https://github.com/actions/setup-java/releases/tag/v6.3.0), [setup-python](https://github.com/actions/setup-python/releases/tag/v7.1.0), [setup-node](https://github.com/actions/setup-node/releases/tag/v7.2.0), [upload-artifact](https://github.com/actions/upload-artifact/releases/tag/v7.0.2), [setup-helm](https://github.com/Azure/setup-helm/releases/tag/v5.0.0) and [Trivy Action](https://github.com/aquasecurity/trivy-action/releases/tag/v0.36.0). Review the upstream commit and release together on updates. Tool versions include [Helm 4.3.3](https://github.com/helm/helm/releases/tag/v4.3.3), [Trivy 0.77.0](https://github.com/aquasecurity/trivy/releases/tag/v0.77.0), [Gitleaks 8.30.1](https://github.com/gitleaks/gitleaks/releases/tag/v8.30.1), [actionlint 1.7.12](https://github.com/rhysd/actionlint/releases/tag/v1.7.12) and [pip-audit 2.10.1](https://github.com/pypa/pip-audit/releases/tag/v2.10.1). Hosted runners supply Go. Scanner downloads and databases require network access. Trivy fails HIGH and CRITICAL findings including unfixed ones. pip-audit reports known vulnerabilities and npm uses the high threshold. Dependency findings remain in job logs. A blocked download is not security clearance.

## Reproduction

The security job runs `ci/test_maven_resolution.py` before `ci/resolve_maven.py`. Both Maven goals use `ci/maven-settings.xml` to mirror all repositories to HTTPS Maven Central. The online dependency resolution uses the setup-java cache and native transport with two retries and a 60-second maximum retry interval. The pinned dependency plugin then writes the runtime tree offline. The security job retains the Maven output and tree in the runner temp directory.

Trivy uses the local Maven repository for dependency analysis and updates its vulnerability database online. The coverage check compares the version of every direct and transitive runtime coordinate in the tree with the POM inventory. Both scanner status and inventory coverage must pass.

Run the following from the repository root in Windows PowerShell with the project virtual environment, Maven, Git Bash, Node, dashboard dependencies, actionlint and Trivy installed. The first resolution starts with an empty repository. The second populates the standard cache used by Trivy. The scan target is a clean publication snapshot so local build output stays out of the inventory.

```powershell
$ErrorActionPreference = 'Stop'
function Confirm-Exit { if ($LASTEXITCODE -ne 0) { throw "Command exited $LASTEXITCODE" } }
$python = (Resolve-Path .venv/Scripts/python.exe).Path
$bash = Join-Path (Split-Path (Split-Path (Get-Command git).Source)) 'bin/bash.exe'
$env:RUNNER_TEMP = (New-Item -ItemType Directory -Path (Join-Path $env:TEMP ([guid]::NewGuid()))).FullName

actionlint .github/workflows/check.yml
Confirm-Exit
@'
const fs = require("fs"), yaml = require("./dashboard/node_modules/yaml");
const workflow = yaml.parse(fs.readFileSync(".github/workflows/check.yml", "utf8"));
const {spawnSync} = require("child_process");
for (const job of Object.values(workflow.jobs)) {
  for (const step of job.steps) {
    if (!step.run || (step.shell && step.shell !== "bash")) continue;
    const input = step.run.replace(/\$\{\{.*?\}\}/g, "expression");
    const check = spawnSync(process.argv[2], ["-n"], {input, encoding: "utf8"});
    if (check.status !== 0) throw Error(check.stderr || check.error);
  }
}
'@ | node - $bash
Confirm-Exit
& $bash -n ci/compose.sh
Confirm-Exit
& $python ci/test_maven_resolution.py -v
Confirm-Exit
& $python ci/resolve_maven.py --local-repo "$env:RUNNER_TEMP/fresh-repo"
Confirm-Exit
& $python ci/resolve_maven.py
Confirm-Exit
$snapshot = (& $python ci/publication.py --snapshot | Select-Object -Last 1)
Confirm-Exit
gitleaks dir --redact=100 --no-banner $snapshot
Confirm-Exit
trivy fs --offline-scan --list-all-pkgs --scanners vuln --severity HIGH,CRITICAL `
  --ignore-unfixed=false --exit-code 1 --format json --output "$env:RUNNER_TEMP/fs.json" $snapshot
$scannerExit = $LASTEXITCODE
& $python ci/check-maven-scan.py "$env:RUNNER_TEMP/maven-tree.json" "$env:RUNNER_TEMP/fs.json"
Confirm-Exit
if ($scannerExit -ne 0) { throw "Trivy exited $scannerExit" }
```

Follow the [pre-push checklist](PRE_PUSH_CHECKLIST.md) and [GitHub guide](GITHUB_SETUP_GUIDE.md). The Windows regression uses a Java archive classpath workaround, while hosted CI exercises standard Maven verify. Helm rendering checks declared resources only. A passing CI build is not deployment evidence or a recovery experiment.
