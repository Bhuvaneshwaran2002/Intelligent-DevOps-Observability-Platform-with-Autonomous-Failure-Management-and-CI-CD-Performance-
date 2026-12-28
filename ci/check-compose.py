"""Consume rendered Compose JSON on stdin. Never log expanded configuration."""
import json
import sys

services = json.load(sys.stdin)["services"]
required = {"postgres", "api-gateway", "user-service", "order-service", "product-service",
            "payment-service", "platform", "ml", "dashboard", "prometheus", "jaeger",
            "loki", "grafana", "alloy"}
if not required <= services.keys():
    sys.exit("Missing required Compose service")
for name in ("platform", "api-gateway", "user-service", "order-service", "product-service", "payment-service"):
    if services[name]["image"] != "observer:local":
        sys.exit("Unexpected application image")
for name, expected in {"dashboard": "signal-dashboard:ci", "ml": "signal-ml:ci"}.items():
    if services[name].get("image") != expected:
        sys.exit("Unexpected CI image")
env = services["platform"]["environment"]
for key, expected in {"SIMULATIONS": "false", "CLUSTER_FAULTS": "false", "RECOVERY_ENABLED": "false",
                      "EMERGENCY_STOP": "true", "GITHUB_REPO": "", "GITHUB_TOKEN": ""}.items():
    if env.get(key) != expected:
        sys.exit("Unsafe CI setting: " + key)
