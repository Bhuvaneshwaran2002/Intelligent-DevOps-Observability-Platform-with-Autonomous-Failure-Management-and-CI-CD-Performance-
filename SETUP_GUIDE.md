# Windows setup

## Phase 5 · Regression and quality assurance · 18 December 2026

From the Signal project root in Windows PowerShell, with JDK 21, Java tools, Maven 3.9, Node 24, npm.cmd, dashboard node_modules, Playwright Chromium and the existing Python 3.12 .venv available, run

```powershell
# Run from the repository root
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\run-regression.ps1
$LASTEXITCODE
```

The script uses the current user's .m2 repository in offline mode. Specify -MavenRepo with an existing populated cache if necessary. The default path uses forked Maven compile, a temporary main JAR, Maven dependency:build-classpath, javac with annotation processing disabled and Surefire. Use -StandardMaven to request the ordinary Maven test-compile goal. All Java outputs are isolated in the timestamped run folder. No clean or dependency installation runs.

The restricted verification session could not launch the original .venv base interpreter. This is the tested alternate command for this workstation. It uses the same project .venv packages with an available Python 3.12 executable.

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\run-regression.ps1 -PythonBase "$HOME\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
$LASTEXITCODE
Get-ChildItem .\.verify\regression-*\report.md | Sort-Object LastWriteTime -Descending | Select-Object -First 1 | Get-Content
```

RemoteSigned applies only to the launched process. The runner restores the original directory, checks exit codes and times out individual commands after 420 seconds by default. Override with -TimeoutSeconds. It records fresh Surefire, pytest and Playwright XML plus the Node summary in .verify/regression-*/report.md. Only reported cases are counted. An incomplete mandatory stage returns a nonzero exit code even when its number of unexecuted tests is unknown.

The Python suites use temporary test storage, including the existing synthetic unit fixture. Never supply an operational model directory. The browser suite owns port 4173, uses the CommonJS runner, and intercepts all API requests. Optional -Live adds the Phase 6 authenticated suite only when explicitly requested. Supply DASHBOARD_URL and ADMIN_PASSWORD privately in the process environment for that mode. Do not include credentials in command arguments or reports.

### Deployment prerequisites

Compose requires DB_PASSWORD, JWT_SECRET and ADMIN_PASSWORD. Provide a shared random HS256 key of at least 32 bytes and an administrator password within the login contract of 10–64 characters. Store actual values outside source control. Existing admin rows are not overwritten on boot. GitHub ingestion optionally uses GITHUB_REPO and GITHUB_TOKEN. Compose sets APP per JVM and assigns the gateway profile. The platform defaults to RECOVERY_ENABLED=false and EMERGENCY_STOP=true when not supplied to the container. A host .env value alone does not override a variable absent from the service environment. The current Compose file sets SIMULATIONS=true for the lab. The regression suite does not invoke it. Review that setting before any shared deployment.

The ML image copies app and data under /srv. The default EVALUATION_BUNDLE_DIR points to the packaged http-1 evidence. MODEL_DIR defaults to /models backed by the existing named model volume. PostgreSQL uses the existing db volume. Keep these volumes and the original Flyway migration files intact. The dashboard build now requires package-lock.json and npm ci. Registry access and a compatible Linux dependency install remain deployment prerequisites.

---

## Existing lab update after this review

Use a normal Windows PowerShell terminal with access to Docker Desktop. This rebuilds local images and recreates only the three selected application containers. Expect a brief interruption. It does not reset PostgreSQL, delete volumes, authorize recovery or install Kubernetes. Keep the current .env and its existing database credentials. Check that the current Docker context really is the local lab.

```powershell
# Run from the repository root
docker context show
docker version
docker compose config --quiet
docker compose ps
docker compose build platform dashboard ml
if ($LASTEXITCODE) { throw 'Image build failed' }
docker compose up -d --no-deps --no-build --wait --wait-timeout 360 platform ml dashboard
if ($LASTEXITCODE) { throw 'Inspect docker compose ps' }
.\.venv\Scripts\python.exe scripts\publish_baselines.py
$env:ADMIN_PASSWORD = ((Get-Content .env | Where-Object { $_ -match '^ADMIN_PASSWORD=' }) -split '=',2)[1].Trim('"')
try {
  $body = @{name='admin';password=$env:ADMIN_PASSWORD} | ConvertTo-Json
  $auth = Invoke-RestMethod http://127.0.0.1:8080/users/login -Method Post -Body $body -ContentType application/json
  $headers = @{Authorization="Bearer $($auth.token)"}
  Invoke-RestMethod http://127.0.0.1:8081/ops/infra -Headers $headers | Select-Object mode,status,message
  (Invoke-RestMethod http://127.0.0.1:8081/ops/model -Headers $headers).models | Select-Object service,version,samples,threshold
} finally {
  Remove-Variable body,auth,headers -ErrorAction SilentlyContinue
  Remove-Item Env:ADMIN_PASSWORD -ErrorAction SilentlyContinue
}
```

Expected results are Docker Compose inventory status, a five-service snapshot after polling, and five model entries. Hard-refresh localhost:3000. The publisher sends measured baseline rows to the new local training endpoint only. It refuses the old uncalibrated endpoint and preserves existing models. Freshly trained versions must be evaluated with new independent post-training observations. No approved fault is automatically repeated.

For acceptance on a fully connected host also run the native checks below. Preserve docs/experiments/http-1 before re-running evidence collection. The script verify-host.ps1 can bring up the entire stack, generate test store records and run browser checks. Do not use it to refresh only the three changed images.

Docker Desktop in Linux container mode is the shortest path. Check hardware virtualization and WSL 2 before installing. Allow roughly 8 GB for the stack as an initial estimate. Resource use has not been benchmarked.

```powershell
winget install Docker.DockerDesktop
winget install EclipseAdoptium.Temurin.21.JDK
winget install Python.Python.3.12
winget install OpenJS.NodeJS.LTS
winget install Kubernetes.kubectl
winget install Helm.Helm
winget install k6.k6
$env:Path = "$env:ProgramFiles\apache-maven-3.9.16\bin;$env:Path"
java -version
mvn.cmd -v
node -v
npm.cmd -v
py -3.12 --version
docker version
docker compose version
kubectl version --request-timeout=5s
helm version
```

Install only missing tools. Maven 3.9.16 was located in Program Files. Java 21, Node 24 and Python 3.12 are pinned by the image definitions. Use the README startup sequence. On systems that restrict unsigned scripts, create .env from .env.example with three independent random secrets of at least 32 bytes each. Leave recovery disabled. Do not print or paste .env into reports.

## Reproduce the continuation on the host

Open PowerShell in the repository root under your ordinary Windows account. Use an environment with access to Maven Central, npm, PyPI and Docker image registries. Start Docker Desktop. No policy changes, SSL overrides or firewall changes are required by the project.

```powershell
Test-NetConnection repo.maven.apache.org -Port 443
Test-NetConnection registry.npmjs.org -Port 443
npm.cmd ping
.\scripts\verify-host.ps1 -StartCompose -TestCluster
```

The script builds dependencies, generates .env only when absent, starts Compose, runs test clients and writes host-checks.csv. It installs Chromium for Playwright and creates disposable test records. Remove -TestCluster for Compose only. No host execution has been confirmed. If your organization disallows local scripts use its approved script-signing process or the individual commands below and in README.md. Do not send credentials. Share only redacted failure messages and the test status CSV.

## Native dependency checks

```powershell
mvn.cmd -B -f platform-backend verify
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r ml-service/requirements.txt
Push-Location ml-service
..\.venv\Scripts\python.exe -m pytest
Pop-Location
Push-Location dashboard
npm.cmd install
npm.cmd run build
npx.cmd playwright install chromium
Pop-Location
```

After Compose is healthy, load the password for tests into this PowerShell process.

```powershell
$env:ADMIN_PASSWORD = ((Get-Content .env | Where-Object { $_ -like 'ADMIN_PASSWORD=*' }) -split '=',2)[1]
py -3.12 tests/api.py
Push-Location dashboard
npm.cmd test
Pop-Location
k6 run tests/load.js
Remove-Item Env:ADMIN_PASSWORD
```

Use only disposable local accounts for the integration checks. tests/api.py persists an additional test user, catalog entry, orders and payments each run.
