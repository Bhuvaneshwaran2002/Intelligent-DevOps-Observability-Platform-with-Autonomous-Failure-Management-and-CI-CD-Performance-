#!/usr/bin/env bash
set -euo pipefail
# No local target or arbitrary project name. Only the hosted runner's ephemeral engine.
[[ ${GITHUB_ACTIONS:-} == true && ${RUNNER_ENVIRONMENT:-} == github-hosted && ${RUNNER_OS:-} == Linux ]]
[[ ${GITHUB_RUN_ID:-} =~ ^[0-9]+$ && ${GITHUB_RUN_ATTEMPT:-} =~ ^[0-9]+$ ]]
export DOCKER_HOST=unix:///var/run/docker.sock
unset DOCKER_CONTEXT GITHUB_REPO GITHUB_TOKEN
project="signalci-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"
empty_env="${RUNNER_TEMP:?}/$project.empty"
: > "$empty_env"
compose() {
  docker compose --env-file "$empty_env" -p "$project" -f docker-compose.yml -f ci/compose.json "$@"
}
wait_for() {
  local label=$1
  shift
  for _ in {1..50}; do
    if "$@" >/dev/null 2>&1; then return 0; fi
    sleep 3
  done
  echo "::error::Readiness failed for $label"
  return 1
}
health() {
  curl -fsS --max-time 5 "http://127.0.0.1:$1/$2" | jq -e '.status | ascii_upcase == "UP"'
}
case "$1" in
  prepare)
    for key in ADMIN_PASSWORD DB_PASSWORD JWT_SECRET; do
      value=$(openssl rand -hex 24)
      echo "::add-mask::$value"
      printf '%s=%s\n' "$key" "$value" >> "$GITHUB_ENV"
    done
    ;;
  build)
    compose config --quiet
    compose config --format json | python3 ci/check-compose.py
    for service in platform ml dashboard; do compose build "$service"; done
    docker run --rm --network none signal-dashboard:ci nginx -t
    ;;
  integration)
    compose up --no-build -d postgres user-service product-service payment-service order-service api-gateway platform ml dashboard prometheus jaeger
    wait_for postgres compose exec -T postgres pg_isready -U lab -d lab
    for service in user-service product-service payment-service order-service; do
      wait_for "$service" compose exec -T "$service" curl -fsS --max-time 5 http://localhost:8080/actuator/health
    done
    wait_for gateway health 8080 actuator/health
    wait_for platform health 8081 actuator/health
    wait_for ml health 8000 health
    wait_for dashboard curl -fsS --max-time 5 http://127.0.0.1:3000/
    python3 tests/api.py
    wait_for monitoring python3 ci/monitoring.py
    ;;
  diagnose)
    # Exclude command lines, environment, application logs, record payloads and headers.
    compose ps -a --format '{{.Service}} {{.State}} {{.Health}}'
    ;;
  cleanup)
    compose down --timeout 15 --volumes --remove-orphans
    ;;
  *) exit 2 ;;
esac
