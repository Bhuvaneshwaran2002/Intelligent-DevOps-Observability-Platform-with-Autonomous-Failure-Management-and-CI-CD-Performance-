"""Train only missing service models on the updated local FastAPI service."""
import csv
import json
from pathlib import Path
from urllib.request import urlopen
from baseline import SERVICES, post

with urlopen("http://127.0.0.1:8000/model-info", timeout=10) as response:
    info=json.load(response)
if info.get("calibration")!="chronological-max":
    raise SystemExit("Rebuild the updated ML service first. Earlier servers lack calibration.")
existing={m["service"] for m in info["models"]}
rows=list(csv.DictReader(Path("docs/experiments/http-1/baseline.csv").open()))
for service in SERVICES:
    if service in existing:
        print(service,"already trained; preserved")
        continue
    samples=[dict(service=service,captured=float(r["captured"]),
                  features={k:float(v) for k,v in r.items() if k not in ("service","captured")})
             for r in rows if r["service"]==service]
    assert len(samples)>=40 and all(a["captured"]<b["captured"] for a,b in zip(samples,samples[1:]))
    meta=post("train",{"source":"measured-normal","samples":samples})
    result=post("predict",samples[-1])
    assert result["trained"] and result["model_version"]==meta["version"]
    print(service,meta["samples"],meta["version"],meta["threshold"])
