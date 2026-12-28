import json
from urllib.request import urlopen

def get(path):
    with urlopen("http://127.0.0.1:" + path, timeout=4) as response:
        return json.load(response)["data"]

expected = {"api-gateway", "user-service", "order-service", "product-service", "payment-service", "platform"}
targets = get("9090/api/v1/targets")["activeTargets"]
up = {t["labels"]["service"] for t in targets if t["labels"].get("job") == "commerce" and t["health"] == "up"}
if not expected <= up or not expected <= set(get("16686/api/services")):
    raise SystemExit("Awaiting scrape targets or tracing services")
