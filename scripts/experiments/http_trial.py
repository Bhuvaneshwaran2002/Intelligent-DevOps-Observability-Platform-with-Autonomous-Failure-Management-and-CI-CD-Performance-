"""One explicitly approved local product-service error trial. No policy writes."""
import json
import os
import time
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from datetime import datetime, timezone
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from baseline import measure, post

token = ""
def api(path, body=None):
    port = 8081 if path.startswith("ops/") else 8080
    req=Request(f"http://127.0.0.1:{port}/{path}", None if body is None else json.dumps(body).encode(),
                {"Content-Type":"application/json","Authorization":"Bearer "+token} if token else {"Content-Type":"application/json"})
    with urlopen(req,timeout=6) as response:
        value=response.read()
        return json.loads(value) if value else None


def run():
    global token
    token=api("users/login",dict(name="admin",password=os.environ["ADMIN_PASSWORD"]))["token"]
    if any(not p["stopped"] or p["mode"]!="DRY_RUN" for p in api("ops/history/recovery_policies")):
        raise RuntimeError("Not stopped")
    if any(t["status"]=="RUNNING" for t in api("ops/history/experiment_results")):
        raise RuntimeError("Overlapping experiment")
    if api("ops/overview")["active"]:
        raise RuntimeError("Open incidents")
    for _ in range(5):
        api("products")
        time.sleep(1)
    directory=Path("research-local")
    directory.mkdir(exist_ok=True)
    path=directory/"approved-trial.json"
    with path.open("x") as f:
        json.dump({"requested":time.time()},f)
    case=api("ops/simulate?service=product-service&kind=ERROR&duration=30",{})
    started=time.time()
    data=dict(id=case["id"],start=case["created"],expires=case["expires"],probes=[])
    print("Trial",case["id"],case["created"],flush=True)
    try:
        for n in range(60):
            time.sleep(max(0,started+n*.5-time.time()))
            ts=time.time()
            try:
                api("products")
                status=200
            except HTTPError as error:
                status=error.code
            data["probes"].append([ts,status])
    finally:
        api("ops/reset?service=product-service",{})
        data["reset"]=time.time()
        path.write_text(json.dumps(data))
    for _ in range(50):
        try:
            api("products")
            status=200
        except HTTPError as error:
            status=error.code
        data["probes"].append([time.time(),status])
        time.sleep(2)
    data["samples"]=measure("product-service",int(started)-30,int(time.time())-5)
    data["result"]=next(t for t in api("ops/history/experiment_results") if t["id"]==case["id"])
    for key in ("incidents","root_cause_analyses","verification_results","recovery_actions","audit_logs"):
        data[key]=[r for r in api("ops/history/"+key) if r["service"]=="product-service" and (r["id"] if key=="incidents" else r["incident"])==data["result"]["incident"]]
    path.write_text(json.dumps(data,indent=2))
    print("Result",data["result"]["status"],data["result"]["detected"],data["result"]["recovered"],len(data["recovery_actions"]))


if __name__=="__main__":
    if sys.argv[1:]!=["--approved-once"]:
        raise SystemExit("Requires explicit approval before invocation")
    run()
