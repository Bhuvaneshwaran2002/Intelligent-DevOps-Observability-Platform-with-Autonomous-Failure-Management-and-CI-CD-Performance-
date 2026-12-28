"""Summarize all recorded trials without substituting missing outcomes."""
import csv
import html
import json
import sys
from collections import defaultdict
from datetime import datetime
from pathlib import Path
from statistics import mean


def instant(value):
    if value is None:
        return None
    result = datetime.fromisoformat(value)
    if result.tzinfo is None:
        raise ValueError("Timestamp requires offset")
    return result


def calculate(trials):
    groups = defaultdict(list)
    ids = set()
    for trial in trials:
        if trial["id"] in ids or trial["method"] not in ("manual", "automatic"):
            raise ValueError("Duplicate trial or unknown method")
        ids.add(trial["id"])
        start = instant(trial["start"])
        end = instant(trial["end"])
        if not start or not end or start >= end:
            raise ValueError("Invalid observation window")
        last = start
        for field in ("detected", "analysis", "action", "completed", "verified"):
            event = instant(trial.get(field))
            if event:
                if event < last or event > end:
                    raise ValueError("Out of order " + field)
                last = event
        if trial["outcome"] == "success" and (not trial.get("verified") or not trial.get("action")):
            raise ValueError("Successful recovery requires an action and verification")
        if not 0 <= trial["healthy"] <= trial["scheduled"]:
            raise ValueError("Probe counts invalid")
        groups[trial["scenario"], trial["method"]].append(trial)
    for (scenario, method), group in sorted(groups.items()):
        def seconds(key, rows):
            return [(instant(t[key])-instant(t["start"])).total_seconds() for t in rows if t.get(key)]
        good = [t for t in group if t["outcome"] == "success"]
        detected, restored = seconds("detected", group), seconds("verified", good)
        total = sum(t["scheduled"] for t in group)
        yield dict(scenario=scenario, method=method, trials=len(group), detected=len(detected),
                   verified=len(good), mttd_s=mean(detected) if detected else None,
                   mttr_s=mean(restored) if restored else None, success=len(good)/len(group),
                   availability=sum(t["healthy"] for t in group)/total if total else None)


def main(file):
    rows = [json.loads(line) for line in file.read_text().splitlines() if line.strip()]
    records = list(calculate(rows))
    if not records:
        raise ValueError("No recorded trials")
    with file.with_suffix(".csv").open("w", newline="") as out:
        writer = csv.DictWriter(out, fieldnames=list(records[0]))
        writer.writeheader()
        writer.writerows(records)
    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="1050" height="{95+36*len(rows)}" style="font:14px sans-serif">',
           '<text x="10" y="22">Elapsed time from onset · detection (blue), action (amber), verification (green)</text>']
    max_s = max((instant(t["end"])-instant(t["start"])).total_seconds() for t in rows)
    svg.append(f'<text x="395" y="46">0 seconds</text><text x="900" y="46">{max_s:.1f} seconds</text>')
    for n, t in enumerate(rows):
        y = 75 + 36*n
        label = html.escape(f'{t["id"]} {t["scenario"]} {t["method"]} {t["outcome"]}')
        svg.append(f'<text x="10" y="{y}">{label}</text>')
        scale = lambda k: 400 + 560*(instant(t[k])-instant(t["start"])).total_seconds()/max_s
        svg.append(f'<path stroke="#a1a1aa" d="M400 {y} H{scale("end")}"/>')
        for k, color in zip(("detected","action","verified"),("#0369a1","#b45309","#15803d")):
            if t.get(k):
                svg.append(f'<circle cx="{scale(k)}" cy="{y}" r="5" fill="{color}"/>')
    file.with_suffix(".svg").write_text("\n".join(svg+["</svg>"]), encoding="utf8")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
