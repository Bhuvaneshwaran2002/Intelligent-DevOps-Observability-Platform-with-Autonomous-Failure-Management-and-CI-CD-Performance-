"""Run only against the local lab. Never save tokens or raw response bodies."""
import base64
import json
import os
import time
import uuid
from urllib.parse import urlencode
from urllib.request import Request, urlopen

password = os.environ["ADMIN_PASSWORD"]


def get(port, route, token=None, data=None, cid=None, raw=False):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = token
    if cid:
        headers["X-Correlation-ID"] = cid
    body = json.dumps(data).encode() if data is not None else None
    req = Request(f"http://127.0.0.1:{port}/{route}", body, headers)
    with urlopen(req, timeout=12) as response:
        assert response.status == 200, (port, route, response.status)
        return response.read() if raw else json.load(response)


def retry(check):
    for _ in range(24):
        if check():
            return
        time.sleep(5)
    raise AssertionError(check.__name__)


def query(expr):
    result = get(9090, "api/v1/query?" + urlencode({"query": expr}))["data"]["result"]
    return float(result[0]["value"][1]) if result else 0


for address in [(3000, ""), (8080, "actuator/health"), (8081, "actuator/health"),
                (8081, "swagger-ui/index.html"), (3001, "api/health"), (9090, "-/ready"),
                (16686, "api/services"), (8000, "docs")]:
    get(*address, raw=True)
    print("OK", *address)

auth = "Bearer " + get(8080, "users/login", data={"name": "admin", "password": password})["token"]
grafana = "Basic " + base64.b64encode(("admin:" + password).encode()).decode()
assert len(get(3001, "api/search?type=dash-db", grafana)) >= 6
for uid in ("prometheus", "loki", "jaeger"):
    assert get(3001, f"api/datasources/uid/{uid}/health", grafana)["status"] == "OK"
retry(lambda: query('sum(up{job="commerce"})') >= 6)
for metric in ("process_cpu_usage", "jvm_memory_used_bytes"):
    assert query('count(' + metric + '{service="product-service"})')
catalog = 'sum(http_server_requests_seconds_count{service="product-service",uri="/products"})'
before = query(catalog)
pid = get(8080, "products", auth, {"name": "Trace trial", "stock": 1, "price": 100})["id"]
cid = str(uuid.uuid4())
get(8080, f"orders?product={pid}", auth, {}, cid)
get(8080, "products", auth)
retry(lambda: query(catalog) > before)
retry(lambda: query('sum(http_server_requests_seconds_sum{service="product-service",uri="/products"})') > 0)


def correlated():
    logs = get(8081, "ops/explore?service=order-service&metric=logs", auth)
    traces = get(16686, "api/traces?service=order-service&operation=http%20post%20%2Forders&limit=50")["data"]
    for trace in traces:
        services = {p["serviceName"] for p in trace["processes"].values()}
        if not {"order-service", "payment-service", "product-service"} <= services:
            continue
        for stream in logs:
            for _, message in stream["values"]:
                if cid in message and trace["traceID"] in message:
                    return True
    return False


retry(correlated)
print("Order log and multi-service trace correlated")
