"""Read-only signal checks for an already running Compose profile. No secrets in output."""
from urllib.request import Request,urlopen
from urllib.parse import urlencode
from pathlib import Path
from datetime import datetime,timezone
import os,json

def fetch(port,path,body=None,token=None):
    headers={"Content-Type":"application/json"}
    if token:
        headers["Authorization"]="Bearer "+token
    request=Request(f"http://127.0.0.1:{port}/"+path,None if body is None else json.dumps(body).encode(),headers)
    with urlopen(request,timeout=15) as response:
        return json.load(response)

auth=fetch(8080,"users/login",dict(name="admin",password=os.environ["ADMIN_PASSWORD"]))["token"]
def ops(path):
    return fetch(8081,"ops/"+path,token=auth)

def main():
    out={"observed":datetime.now(timezone.utc).isoformat(),"ranges":{},"traces":{}}
    data=ops("overview")
    out["active"]=data["active"]
    out["up"]={s:m.get("up") for s,m in data["samples"].items()}
    out["recovery_actions_on_first_page"]=len(ops("history/recovery_actions"))
    out["modes"]={p["service"]:[p["mode"],p["stopped"]] for p in ops("history/recovery_policies")}
    out["alerts_at_startup"]=[{k:r[k] for k in ["incident","service","created","detail"]} for r in ops("history/alerts") if r["incident"]<=4]
    for service in sorted(out["up"]):
        out["ranges"][service]={}
        for metric in ("cpu","memory","latency","errors","requests","jvm","p50","p95","p99","uptime","connections","restarts"):
            try:
                values=ops("explore?"+urlencode(dict(service=service,metric=metric,minutes=60)))
                out["ranges"][service][metric]=len([v for v in values if v[1] not in ["NaN","+Inf","-Inf"]]) if isinstance(values,list) else None
            except Exception as ex:
                out["ranges"][service][metric]=type(ex).__name__
    out["windows"]={m:len(ops(f"explore?service=product-service&metric=cpu&minutes={m}")) for m in (15,60,360,1440)}
    traces=fetch(16686,"api/traces?"+urlencode(dict(service="order-service",operation="http post /orders",lookback="1h",limit=15)))["data"]
    spanning=[t for t in traces if {"api-gateway","order-service","product-service","payment-service"}<={p["serviceName"] for p in t["processes"].values()}]
    logs=[json.loads(v[1]) for s in ops("explore?service=order-service&metric=logs&minutes=60") for v in s["values"]]
    matches=[t for t in spanning if any(l.get("traceId")==t["traceID"] and l.get("correlation") and l.get("spanId") for l in logs)]
    out["traces"]=dict(orders=len(traces),spanning=len(spanning),correlated=len(matches))
    print(out["traces"],out["windows"],out["ranges"]["product-service"],out["active"])
    target=Path("docs/experiments/http-1")
    target.mkdir(parents=True,exist_ok=True)
    (target/"signals.json").write_text(json.dumps(out,indent=2))
if __name__=="__main__":
    main()
