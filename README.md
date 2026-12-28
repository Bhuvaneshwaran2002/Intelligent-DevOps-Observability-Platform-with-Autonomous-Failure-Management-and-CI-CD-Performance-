# Intelligent DevOps Observability Platform with Autonomous Failure Management and CI/CD Performance Analytics

Signal is an academic laboratory for studying whether bounded recovery can shorten service interruptions. A simulated store generates traffic, a collector evaluates service telemetry and operators inspect evidence and authorize changes through the dashboard.

**Phase 7.5.3 integration branch.** Local regression passed 113/113. The [Signal CI Pipeline](CI_CD_PIPELINE.md) is prepared for GitHub-hosted runners and has not run remotely. Read the [security audit](SECURITY_AUDIT_REPORT.md), [pre-push checklist](PRE_PUSH_CHECKLIST.md) and [GitHub setup guide](GITHUB_SETUP_GUIDE.md). The earlier dashboard remains in [legacy/grafana-dashboard](legacy/grafana-dashboard/).

The operator reported 134 live passes on the existing Windows deployment. Five active model evaluations lacked matching evidence, checkout was skipped and GitHub was unconfigured. This branch has not been deployed. See the [measured trial](EXPERIMENT_RESULTS.md) for evidence and limitations.

See [host update](SETUP_GUIDE.md), [completion report](FINAL_REPORT.md), [module tracker](PROJECT_COMPLETION_TRACKER.md), [test evidence](TEST_REPORT.md) and [manual register](MANUAL_TEST_REPORT.md).

[Overview](docs/screenshots/Overview.png) | [Service health](docs/screenshots/Service-Health.png) | [Infrastructure fallback](docs/screenshots/Infrastructure.png) | [Mobile](docs/screenshots/Mobile.png) | [Exported report](docs/experiments/http-1/dashboard.pdf)

## Windows quick start

From this repository in PowerShell with Docker Desktop running and network access to package and image registries, run the following. For a fresh install only, the setup script creates .env once. On the existing host follow SETUP_GUIDE.md.

```powershell
docker version
docker compose version
.\scripts\setup.ps1
docker compose config --quiet
docker compose build platform dashboard ml
docker compose up -d --no-build
docker compose ps
```

Use admin and the locally generated ADMIN_PASSWORD from .env. PostgreSQL stores the original password hash on first startup. Changing the file does not rotate an existing user. Stop with `docker compose down` to retain named volumes.

| Component | Intended local address |
|---|---|
| React dashboard | http://localhost:3000 |
| Store gateway | http://localhost:8080 |
| Platform | http://localhost:8081/ops/overview |
| Swagger | http://localhost:8081/swagger-ui/index.html |
| Grafana | http://localhost:3001 |
| Prometheus | http://localhost:9090 |
| Jaeger | http://localhost:16686 |
| ML API | http://localhost:8000/docs |

## Repository map

- platform-backend contains one Java 21 Spring Boot Maven image. APP selects the gateway, platform, user, product, order or payment process. Each process has its own HTTP port inside its container. The services share one database.
- dashboard contains React, TypeScript, Vite, Tailwind, Recharts, Lucide, Router and nginx.
- ml-service contains FastAPI inference, training and Pytest cases.
- infrastructure holds the Helm chart, Alloy pipeline, Prometheus targets and Grafana provisioning. Docker Compose uses the Loki and Jaeger images' built-in configuration.
- scripts, tests, docs/experiments and .github/workflows hold installation, traffic generation, checks, evidence and CI.

Read [setup](SETUP_GUIDE.md), [deployment](DEPLOYMENT_GUIDE.md), [operator guide](USER_GUIDE.md), [architecture](ARCHITECTURE.md), [API](API_DOCUMENTATION.md), [schema](DATABASE_DESIGN.md), [model](ML_MODEL_DOCUMENTATION.md), [security](SECURITY.md) and [troubleshooting](TROUBLESHOOTING.md).


## Phase 6.6 | 21 December 2026

Start with the [integration report](LIVE_INTEGRATION_REPORT.md), [incident diagnostics](INCIDENT_DIAGNOSTICS.md), [known issues](KNOWN_ISSUES.md) and [Windows commands](DEPLOYMENT_GUIDE.md#phase-66-targeted-compose-update). These supersede earlier status summaries. The local regression passed 92/92. The updated images have not been deployed. The last saved Windows report shows incidents 7, 10 and 11 resolved without attribution. Recovery stays disabled and GitHub remains unconfigured.

Run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\verify-live.ps1` from the project root for read-only diagnostics. Add `-NormalTraffic` for one minute of business reads and a 12-second scrape wait. The verifier never opts into checkout. Check .verify/live-*/report.md and checks.csv. Keep local evidence and secrets out of source control.
