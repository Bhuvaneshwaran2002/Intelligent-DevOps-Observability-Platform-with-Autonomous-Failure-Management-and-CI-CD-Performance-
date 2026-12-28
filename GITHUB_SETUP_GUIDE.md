# Signal GitHub integration

## Current boundary

The authorized worktree is signal-github-integration on phase7-integration based on origin/main at dd9fcd4. The operator reported a public repository, zero workflows and zero runs before integration. This phase changes local files only. No credentials, workflow execution, remote settings, commits or pushes were created.

After review and separately authorized publication, open Actions and select Signal CI Pipeline. A push to the integration branch will automatically request a run. Review each job, the summary and anonymous XML reports. Manual Run workflow is available once the workflow exists on the default branch and Actions is enabled. Choose the intended ref. See [GitHub manual workflow guidance](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow). No application integration token is needed for ordinary CI.

## Later application configuration

Keep these values unset through this phase. The exact future repository setting is

```dotenv
GITHUB_REPO=Bhuvaneshwaran2002/Intelligent-DevOps-Observability-Platform-with-Autonomous-Failure-Management-and-CI-CD-Performance-
```

Preserve the trailing hyphen. Use owner/repository without protocol, credentials or query string. The backend accepts optional GITHUB_TOKEN via the platform environment. Use an approved secret store with repository-specific read access to metadata, contents, Actions and deployments. Never put application tokens in the workflow, frontend, documentation, test evidence or repository. The summary job uses GitHub's separate short-lived job permission. Unauthenticated public reads have lower limits.

Following a future approved configuration change, inspect the authenticated GET /ops/github and the CI/CD Analytics page. Verify repository, sync status, recent history and UTC timestamps against the actual GitHub run record. Investigate partial or denied reads before drawing conclusions. Do not use CI-generated data as evidence of deployed application behavior.

## Measurement rules

[Github.java](platform-backend/src/main/java/lab/Github.java) polls at five-minute fixed delay. It reads at most three pages of 50 [workflow runs](https://docs.github.com/en/rest/actions/workflow-runs) and three pages of ten [deployments](https://docs.github.com/en/rest/deployments/deployments), then checks the latest [deployment status](https://docs.github.com/en/rest/deployments/statuses) and commit committer date. A full final page marks the sync partial. Failed and partial syncs withhold aggregates. HTTP 403/429 postpones polling by at least five minutes and respects numeric Retry-After and exhausted rate-limit resets. Other failures retry at the next poll. See [rate-limit guidance](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api).

The platform uses distinct URL indexes for workflow and deployment records. It updates changed records at the same URL and counts the latest stored attempt per run. Notifications fire on changed failed run data. Aggregates use records for the configured repository only. Legacy unscoped records do not enter the summary.

| Measure | Definition over the trailing 30 days |
|---|---|
| Total runs | Completed runs with start timestamps in range |
| Successful / failed | Exact success / failure conclusions. Other conclusions remain in the total |
| Build success | Successful divided by total completed |
| Average duration | Mean nonnegative run_started_at to updated_at interval, an approximation |
| Deployment frequency | Successful production deployment statuses per 30 calendar days, reported per day |
| Change failure | Failed or error production statuses divided by known terminal production statuses |
| Lead time | Successful production status time minus valid committer timestamp |
| Recovery time | Mean interval from failure/error to next later production success, paired failures only |

Instants account for timezone offsets. Missing evidence yields unavailable rates or times. A successful workflow alone never creates a deployment. Change failure and recovery are deployment-status proxies. Actual customer impact, verified incident MTTR and causal attribution require separate evidence. Future work needs genuine production environment records, terminal statuses, reliable SHA linkage, coverage beyond page caps and reconciliation of reruns and inactive statuses. No synthetic deployment is published here.
