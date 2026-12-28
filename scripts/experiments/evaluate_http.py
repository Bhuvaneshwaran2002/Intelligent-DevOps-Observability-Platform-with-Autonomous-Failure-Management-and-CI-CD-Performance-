"""Evaluate only the approved trial against the already persisted pre-trial product model."""
import csv
import json
import os
from datetime import datetime, timezone
from pathlib import Path
import sys

root=Path("research-local")
os.environ["MODEL_DIR"]=str((root/"models").resolve())
sys.path.insert(0,str(Path("ml-service").resolve()))
from app import main

trial=json.loads((root/"approved-trial.json").read_text())
out=Path("docs/experiments/http-1")
out.mkdir(parents=True,exist_ok=True)
start=datetime.fromisoformat(trial["start"]).timestamp()
reset=trial["reset"]
def utc(ts):
    return datetime.fromtimestamp(ts,timezone.utc).isoformat()

with (out/"probes.csv").open("w",newline="") as f:
    writer=csv.writer(f)
    writer.writerow(["at","http_status"])
    writer.writerows((utc(ts),code) for ts,code in trial["probes"])

labels=[]
summary=[]
for row in trial["samples"]:
    ts=row["captured"]
    outcomes=[code for time,code in trial["probes"] if ts-5 < time <= ts]
    label=None
    if ts>=start+5 and ts<reset and outcomes and all(c==500 for c in outcomes):
        label=True
    if ts>=reset+35 and outcomes and all(c==200 for c in outcomes):
        label=False
    if label is not None:
        labels.append(main.Labeled(**row,observed_at=utc(ts),fault=label))
    prediction=main.predict(main.Sample(**row))
    summary.append(dict(observed_at=utc(ts),elapsed_s=round(ts-start,3),**row["features"],fault=label,
                        anomaly=prediction["anomaly"],score=prediction["anomaly_score"],
                        threshold=prediction["threshold"],risk=prediction["risk_level"]))

with (out/"samples.csv").open("w",newline="") as f:
    w=csv.DictWriter(f,fieldnames=sorted(set().union(*(r.keys() for r in summary))))
    w.writeheader()
    w.writerows(summary)

report=main.evaluate_batch(labels)
result=trial["result"]
report.update(trial=trial["id"],started=trial["start"],reset=utc(reset),detected=result["detected"],
              resolved=result["recovered"],recovery_source=result["recovery_source"],
              actions=len(trial["recovery_actions"]),probes=len(trial["probes"]),
              http500=sum(c==500 for _,c in trial["probes"]),http200=sum(c==200 for _,c in trial["probes"]),
              rca=trial["root_cause_analyses"][0]["detail"]["ranked"],
              analysis_at=trial["root_cause_analyses"][0]["created"])
(out/"evaluation.json").write_text(json.dumps(report,indent=2))
print(json.dumps(report,indent=2))
svg=['<svg xmlns="http://www.w3.org/2000/svg" width="900" height="410" viewBox="0 0 900 410" style="background:#101319;fill:#e5e7eb;font:14px sans-serif">',
     '<text x="46" y="32" style="font-size:20px">Product service · experiment 1</text>',
     '<text x="46" y="58">Measured HTTP error fraction · trailing 30 seconds</text>']
x=lambda t:200+t*5
for y,v in [(95,"100%"),(195,"50%"),(295,"0%")]:
    svg.append(f'<text x="14" y="{y+4}">{v}</text><path d="M60 {y} H860" stroke="#394453"/>')
for t in range(-20,131,20):
    svg.append(f'<text x="{x(t)-9}" y="324">{t}s</text>')
for key,color,name,n in [(0,"#f87171","Injected",0),(datetime.fromisoformat(result["detected"]).timestamp()-start,"#fbbf24","Detected",1),(reset-start,"#c4b5fd","Reset",2),(datetime.fromisoformat(result["recovered"]).timestamp()-start,"#34d399","Resolved",3)]:
    svg.append(f'<path d="M{x(key)} 87 V295" stroke="{color}" stroke-dasharray="4 4"/><text x="{60+n*207}" y="374" fill="{color}">{name} {key:.2f}s</text>')
pts=" ".join(f'{x(r["elapsed_s"])},{295-r["errors"]*200}' for r in summary if "errors" in r)
svg.append(f'<polyline points="{pts}" fill="none" stroke="#22d3ee" stroke-width="3"/></svg>')
(out/"timeline.svg").write_text("\n".join(svg),encoding="utf8")
