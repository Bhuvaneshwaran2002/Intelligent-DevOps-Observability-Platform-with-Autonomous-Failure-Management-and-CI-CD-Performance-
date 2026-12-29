"""Capture a measured baseline under normal traffic, with no credentials written."""
import json, os, time, urllib.request
from pathlib import Path

def request(url, data=None, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request("http://127.0.0.1:" + url, json.dumps(data).encode() if data else None, headers)
    with urllib.request.urlopen(req, timeout=15) as response:
        return json.load(response)

jwt = request("8080/users/login", {"name": "admin", "password": os.environ["ADMIN_PASSWORD"]})["token"]
samples = []
for i in range(40):
    rows = request("8081/ops/overview", token=jwt)["samples"]
    for name, values in rows.items():
        if values.get("up") == 1 and values.get("errors") == 0 and values.get("requests",0)>0:
            samples.append(dict(service=name, features=values, captured=time.time()))
    time.sleep(20)
Path("baseline.json").write_text(json.dumps(samples))
for service in sorted({s["service"] for s in samples}):
    batch = [s for s in samples if s["service"] == service]
    if len(batch) >= 32:
        print(request("8000/train", {"source": "measured-normal", "samples": batch}))
    else:
        print(service, "insufficient observations")
