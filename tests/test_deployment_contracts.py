"""Offline cross-component checks. No service, socket, or volume access."""
from pathlib import Path
import hashlib
import json
import re

ROOT = Path(__file__).resolve().parents[1]


def read(path):
    return (ROOT / path).read_text(encoding="utf-8-sig")


COMPOSE = json.loads(read("docker-compose.yml"))
SERVICES = COMPOSE["services"]
JAVA = "platform-backend/src/main/java/lab/"


def test_dashboard_and_gateway_paths():
    nginx = read("dashboard/nginx.conf")
    assert "location /ops/" in nginx and "http://platform:8080" in nginx
    assert "location /users/" in nginx and "http://api-gateway:8080" in nginx
    assert "try_files $uri /index.html" in nginx
    assert "COPY package.json package-lock.json" in read("dashboard/Dockerfile")
    assert "RUN npm ci" in read("dashboard/Dockerfile")
    assert "COPY src src" in read("platform-backend/Dockerfile")
    assert '/users/login' in read(JAVA + "Commerce.java")
    assert '/users/login' in read("dashboard/src/main.tsx")
    assert "/ops/github" in read(JAVA + "Github.java")
    for path in ["overview", "model", "users", "infra", "explore", "history/{table}"]:
        assert f'@GetMapping("/{path}")' in read(JAVA + "Ops.java")


def test_dashboard_histories_exist_in_ops_and_schema():
    ops = read(JAVA + "Ops.java")
    schema = read("platform-backend/src/main/resources/db/migration/V1__schema.sql")
    names = set(re.findall(r'"(\w+)"', ops.split("tables=Set.of(", 1)[1].split(");", 1)[0]))
    requested = read("dashboard/src/main.tsx").split("const tables = [", 1)[1].split("]", 1)[0]
    history = set(re.findall(r"\w+", requested)) - {"overview", "infra", "model", "users", "github"}
    assert history and history <= names
    for name in names:
        columns = schema.split("create table " + name + "(", 1)[1].split(";", 1)[0]
        assert "service " in columns
    assert "db:/var/lib/postgresql/data" in SERVICES["postgres"]["volumes"]
    assert "recovery_source" in read("platform-backend/src/main/resources/db/migration/V2__trials.sql")


def test_ml_bundle_and_api_match():
    assert "COPY data data" in read("ml-service/Dockerfile")
    assert "models:/models" in SERVICES["ml"]["volumes"]
    assert {"db", "models"} <= COMPOSE["volumes"].keys()
    bundle = ROOT / "ml-service/data/experiments/http-1"
    for name, digest in json.loads((bundle / "manifest.json").read_text())["files"].items():
        content = (bundle / name).read_bytes()
        assert hashlib.sha256(content).hexdigest() == digest
        assert (ROOT / "docs/experiments/http-1" / name).read_bytes() == content
    ops, ml = read(JAVA + "Ops.java"), read("ml-service/app/main.py")
    assert 'sources.ml("predict"' in ops and '@app.post("/predict")' in ml
    assert "http://ml:8000/model-metrics" in ops and '@app.get("/model-metrics")' in ml


def test_observability_wiring():
    prom = read("infrastructure/prometheus/config.yml")
    alloy = read("infrastructure/alloy/config.alloy")
    assert "job_name: commerce" in prom and "/actuator/prometheus" in prom
    assert '"/logs/*.log"' in alloy and '"job" = "commerce"' in alloy
    assert "http://loki:3100/loki/api/v1/push" in alloy
    assert "logs:/logs:ro" in SERVICES["alloy"]["volumes"]
    for name, service in SERVICES.items():
        if service.get("build") == "./platform-backend":
            assert f"{name}:8080" in prom and f"service: {name}" in prom
            assert service["environment"]["LOGGING_FILE_NAME"] == f"/logs/{name}.log"
            assert "logs:/logs" in service["volumes"]
    assert "http://jaeger:4318/v1/traces" in read("platform-backend/src/main/resources/application.yml")
    sources = read("infrastructure/grafana/datasources/sources.yml")
    for endpoint in ("prometheus:9090", "jaeger:16686", "loki:3100"):
        assert endpoint.split(":")[0] in SERVICES
        assert "http://" + endpoint in sources and "http://" + endpoint in read(JAVA + "Sources.java")
    dashboards = list((ROOT / "infrastructure/grafana/json").glob("*.json"))
    assert dashboards and all(json.loads(path.read_text(encoding="utf-8-sig"))["panels"] for path in dashboards)
