# Deployment

## Phase 7.4.1 isolated verification

Run these PowerShell commands from the integration checkout on a host with Java 21, Maven 3.9, the project Python 3.12 venv, Node 24, the locked dashboard dependencies, Playwright Chromium, and the scanner versions in the CI guide. Each native command has its own exit code. A nonzero exit requires investigation. Use a fresh shell for the scan environment.

```powershell
git branch --show-current
git rev-parse --short HEAD
gh run view 52270198016 --log-failed
$py = (Resolve-Path .venv/Scripts/python.exe).Path
$m2 = "-Dmaven.repo.local=$HOME/.m2/repository"
$plugin = 'org.apache.maven.plugins:maven-dependency-plugin:3.10.0'
$check = (New-Item -ItemType Directory (Join-Path '.verify' ("phase741-" + [guid]::NewGuid()))).FullName
mvn.cmd -B -ntp -f platform-backend/pom.xml $m2 verify
& $py ci/verify-java.py
& $py -m pip check
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/run-regression.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File tests/verify-contracts.ps1
npm.cmd --prefix dashboard audit --audit-level=high
& "$env:TEMP/signal-security-tools/Scripts/python.exe" -m pip_audit -r ml-service/requirements.txt
actionlint .github/workflows/check.yml
helm lint infrastructure/helm --namespace observer-demo
helm template lab infrastructure/helm --namespace observer-demo
& $py ci/publication.py
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/scan-publication.ps1
```

For the current unstaged edits, build a second scan directory from actual worktree files. The existing publication snapshot reads tracked files from the Git index. Run each gate individually, inspect its exit code, and retain both scanner results. Keep Trivy database updates enabled.

```powershell
$source = (New-Item -ItemType Directory (Join-Path $check 'source')).FullName
git ls-files --cached --others --exclude-standard | ForEach-Object {
    $dest = Join-Path $source $_
    [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($dest)) | Out-Null
    Copy-Item -LiteralPath $_ -Destination $dest -ErrorAction Stop
}
gitleaks dir --redact=100 --no-banner $source
mvn.cmd -B -ntp -f platform-backend/pom.xml $m2 "-Dmaven.resolver.transport=native" "-Daether.connector.http.retryHandler.count=2" "-Daether.connector.http.retryHandler.intervalMax=60000" "${plugin}:resolve"
mvn.cmd -B -ntp -o -f platform-backend/pom.xml $m2 "${plugin}:tree" "-Dscope=runtime" "-DoutputType=json" "-DoutputFile=$check/tree.json"
trivy fs --offline-scan --list-all-pkgs --scanners vuln --severity HIGH,CRITICAL --ignore-unfixed=false --exit-code 1 --format json --output "$check/fs.json" $source
& $py ci/check-maven-scan.py "$check/tree.json" "$check/fs.json"
```

Use an isolated Docker engine with registry and advisory access. Both builds request fresh layers and use only the phase-specific tags. The smoke commands run with isolated networking, no host ports and no volume mounts. Run the scans independently so either image can report findings.

```powershell
docker build --pull --no-cache --progress=plain -t signal-ml:phase741 ./ml-service
docker build --pull --no-cache --progress=plain -t signal-dashboard:phase741 ./dashboard
docker run --rm --network none signal-ml:phase741 dpkg-query -W
docker run --rm --network none signal-dashboard:phase741 apk list --installed
docker run --rm --network none signal-dashboard:phase741 nginx -t
docker run --rm --network none signal-ml:phase741 python -c "from app.main import Sample,health,predict; assert health()['status']=='up'; assert predict(Sample(service='smoke',features={'up':1}))['input_quality']['traffic']=='unknown'"
trivy image --image-src docker --scanners vuln --severity HIGH,CRITICAL --ignore-unfixed=false --exit-code 1 --format json --output "$check/ml.json" signal-ml:phase741
trivy image --image-src docker --scanners vuln --severity HIGH,CRITICAL --ignore-unfixed=false --exit-code 1 --format json --output "$check/dashboard.json" signal-dashboard:phase741
```

Record the resolved base digests from the plain build output, the image IDs and the Trivy database version alongside both reports. A missing report or failed download leaves the count unknown. [CI evidence](TEST_REPORT.md) · [Finding inventory](SECURITY_REMEDIATION_REPORT.md)

## Current deployment boundary

The existing 14-container Compose start was reported by the host operator and the service APIs were reachable. This session could not access the Docker Desktop CLI or cluster tools. Apply the targeted update in SETUP_GUIDE.md before using the new endpoint or calibration code. The revised dashboard preview is temporary. There is no persistent preview URL.

Node reported about 0.87-1.09 GiB free while Compose and tests were active. The full Kubernetes profile was not launched in parallel. Before a separate authorized run check `node -p "require('os').freemem()/2**30"`, `kubectl config current-context`, `kubectl cluster-info`, `kubectl get nodes`, `helm version` and `helm lint infrastructure/helm -n observer-demo`. With the lab installed, use `kubectl auth can-i list pods -n observer-demo --as=system:serviceaccount:observer-demo:observer`. Do not grant cluster-wide list privileges just to populate the inventory.

Compose publishes only loopback ports. It uses Docker's project network, named volumes for PostgreSQL, logs, Prometheus and models, and transient Jaeger and Loki stores. Start with the README. Check /actuator/health on 8080 and 8081, /health on 8000 and the Prometheus targets. Wait for the first two scrapes before generating requests.

## Single-node Kubernetes lab

Use a dedicated Docker Desktop local context with local image sharing, a default storage class and metrics-server for HPA. Confirm the current context before installing. The installer intentionally fails if observer-demo already exists. Use the generated .env. Keep secrets outside Helm values.

```powershell
kubectl config current-context
kubectl cluster-info
kubectl get nodes
kubectl get storageclass
docker build -t observer:local platform-backend
docker build -t observer-ml:local ml-service
docker build -t observer-dashboard:local dashboard
helm lint infrastructure/helm --namespace observer-demo
helm template lab infrastructure/helm --namespace observer-demo
.\scripts\cluster.ps1
kubectl -n observer-demo get deploy,pods,svc,pvc,hpa
kubectl -n observer-demo port-forward svc/dashboard 3000:80
```

Run each additional port forward in a separate terminal. Use svc/platform 8081:8080, svc/api-gateway 8080:8080, svc/ml 8000:8000, svc/grafana 3001:3000, svc/prometheus 9090:9090 and svc/jaeger 16686:16686. Stop the Compose profile first to avoid collisions.

Only the docker-desktop context is accepted by scripts/cluster.ps1. For an isolated installation with crash and deployment injection explicitly enabled use `.\scripts\cluster.ps1 -ClusterFaults` in place of the ordinary install. Never run it on a shared namespace. The default setting is false. The flag permits an operator to cause a bounded rollout or one container exit even with recovery stopped. A manual reset or expiry triggers guarded cleanup independently of recovery policy. If cleanup reports drift, inspect the deployment and audit log. Do not retry with broader privileges.

For a separately authorized live trial set RECOVERY_ENABLED=true before creating the namespace and secret. Start with a stopped policy, verify the Role and resource names, then explicitly enable MANUAL for one product-service experiment. Validate the new deployment generation, available replicas, HTTP checks, audit entries and verification result before trying AUTO. Return policies to stopped after each trial. Never authorize changes outside this disposable namespace.

Helm uses shared single-node log storage. Multiple replicas can contend over log files. Grafana provisioning files are copied into the chart and must be synchronized after edits. The ML model store, metrics and traces are ephemeral in this profile. Test image pulls and cluster resources before relying on this profile. No live installation was executed.


## Phase 6.6 targeted Compose update

These commands apply only to the existing Signal project. The agent did not execute the deployment. Use an unrestricted Windows PowerShell on the Docker host. Leave the separate OpenTelemetry demo untouched. Keep the existing project name, .env and volumes. Check the current baseline before making any planned changes.

```powershell
# Run from the repository root
docker compose config --quiet
docker compose ps
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\verify-live.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\verify-contracts.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\run-regression.ps1 -PythonBase "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe"
Push-Location dashboard
try { npm.cmd audit } finally { Pop-Location }
```

The agent used the same regression command with `-PythonBase "$HOME\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"`. Omit the override if the project virtual environment works directly. Check the reports before proceeding. Older images may lack safeguards metadata and fixed windows.

### Later authorized deployment only

Build one image at a time. Six Java roles share observer:local, so build that tag once through platform. Stop on any build failure. This sequence recreates changed application containers only. Do not run down, prune, setup, training or cluster scripts.

```powershell
foreach ($service in 'platform','ml','dashboard') {
  docker compose build $service
  if ($LASTEXITCODE -ne 0) { throw "Build failed for $service" }
}
docker compose up -d --no-deps --no-build ml user-service product-service payment-service order-service api-gateway platform dashboard
if ($LASTEXITCODE -ne 0) { throw 'Application update failed' }
docker compose ps
docker compose images
docker compose exec -T dashboard nginx -t
docker compose exec -T postgres pg_isready -U lab -d lab
```

Wait for backend and gateway health UP, then run the post-deployment checks. They include only authentication and reads. Traffic can lead to normal monitoring and reconciliation.

```powershell
Invoke-RestMethod http://localhost:8081/actuator/health
Invoke-RestMethod http://localhost:8080/actuator/health
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\verify-live.ps1 -NormalTraffic -TimeoutSeconds 10 -Retries 1
Get-ChildItem .verify -Directory -Filter 'live-*' | Sort-Object LastWriteTime -Descending | Select-Object -First 1 FullName
```

The verifier waits 12 seconds after traffic and writes checks.csv and report.md. Exit 1 means failed checks and exit 2 indicates blocked checks without a failure. SKIPPED and NOT CONFIGURED are separate. For standalone read-only load use `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\generate-normal-traffic.ps1 -DurationSeconds 60 -RequestsPerSecond 1 -TimeoutSeconds 5`. Checkout requires the explicit -CreateDemoOrder switch and persists demo data. It is excluded from verification.

Confirm five stopped DRY_RUN policies, global stop, disabled recovery, historical-only product evaluation and both Nginx proxy paths. Compare new image IDs to current local tags. The December 20 IDs are pre-build references only. See [known limitations](KNOWN_ISSUES.md).


## Phase 7.2 security review, 22 December 2026

The ML image installs only ml-service/requirements-runtime.txt. Local tests and CI install ml-service/requirements.txt, which includes runtime pins. After [security clearance](SECURITY_REMEDIATION_REPORT.md) and compatibility verification, rebuild the shared Java image and ML image in a separate authorized deployment. Scan those exact images before promotion. No dashboard dependency changed. Preserve the existing model volume and evidence. No rebuild is part of this review.
