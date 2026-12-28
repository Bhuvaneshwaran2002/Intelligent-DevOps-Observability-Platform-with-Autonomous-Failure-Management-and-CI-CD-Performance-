"""Sample real aligned Prometheus windows. Never infer ground truth from model output."""
import argparse
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen, Request

SERVICES = ("product-service", "order-service", "payment-service", "user-service", "api-gateway")
DEST = Path("research-local")


def measure(service, start, end, step=5):
    if service not in SERVICES or not 0 < end-start <= 7200:
        raise ValueError("Invalid target or window")
    selector = '{service="' + service + '"'
    business = selector + ',uri!~"/actuator.*"'
    count = "sum(rate(http_server_requests_seconds_count" + business + "}[30s]))"
    queries = {
        "up": "min(up" + selector + "})",
        "cpu": "max(process_cpu_usage" + selector + "})",
        "jvm": "sum(jvm_memory_used_bytes" + selector + "})",
        "memory": "sum(jvm_memory_used_bytes" + selector + ',area="heap"})/sum(jvm_memory_max_bytes' + selector + ',area="heap"})',
        "requests": count,
        "latency": "sum(rate(http_server_requests_seconds_sum" + business + "}[30s]))/" + count,
        "errors": "(sum(rate(http_server_requests_seconds_count" + business + ',status=~"5.."}[30s])) or vector(0))/clamp_min(' + count + ",0.001)"
    }
    index = {}
    for key, query in queries.items():
        params = urlencode(dict(query=query, start=start, end=end, step=step))
        with urlopen("http://127.0.0.1:9090/api/v1/query_range?" + params, timeout=8) as r:
            for stream in json.load(r)["data"]["result"]:
                for ts, value in stream["values"]:
                    if 0 <= float(value) < float("inf"):
                        index.setdefault(ts, {})[key] = float(value)
    return [dict(service=service, captured=ts, features=features) for ts, features in sorted(index.items())
            if "up" in features]


def post(endpoint, payload):
    req = Request("http://127.0.0.1:8000/" + endpoint, json.dumps(payload).encode(), {"Content-Type":"application/json"})
    with urlopen(req, timeout=30) as r:
        return json.load(r)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("start", type=int)
    parser.add_argument("end", type=int)
    parser.add_argument("--train", action="store_true")
    args = parser.parse_args()
    DEST.mkdir(exist_ok=True)
    for name in SERVICES:
        rows = measure(name, args.start, args.end)
        clean = [r for r in rows if r["features"].get("requests",0)>0 and r["features"].get("up")==1
                 and r["features"].get("errors")==0 and len(r["features"])==7]
        print(name,len(rows),len(clean),flush=True)
        (DEST / (name + ".json")).write_text(json.dumps(clean))
        if args.train and len(clean)>=40:
            meta=post("train",dict(source="measured-normal",samples=clean))
            print(meta,flush=True)
