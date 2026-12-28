"""One supervised lab trial. Never changes authorization, policies or credentials."""
import argparse
import json
import os
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen


def now():
    return datetime.now(timezone.utc).isoformat()


def http(port, path, token=None, body=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = Request(f"http://127.0.0.1:{port}/{path}", None if body is None else json.dumps(body).encode(), headers)
    with urlopen(req, timeout=5) as response:
        raw = response.read()
        return json.loads(raw) if raw else None


def run(args):
    token = http(8080, "users/login", body={"name": "admin", "password": os.environ["ADMIN_PASSWORD"]})["token"]
    service = "product-service"

    def ops(path, post=False):
        return http(8081, "ops/" + path, token, {} if post else None)

    def history(table):
        return [r for r in ops("history/" + table) if r["service"] == service]

    policy = next(iter(history("recovery_policies")))
    if args.method == "manual":
        if policy["mode"] != "DRY_RUN":
            raise SystemExit("Manual arm requires DRY_RUN")
    elif policy["mode"] != "AUTO" or policy["action"] != "ROLLBACK" or policy["stopped"]:
        raise SystemExit("Select enabled AUTO / ROLLBACK explicitly for the automated arm")
    if ops("overview")["active"] or any(r["status"] == "RUNNING" for r in history("experiment_results")):
        raise SystemExit("Start from a clean incident and simulation state")
    output = Path("trial-data")
    output.mkdir(exist_ok=True)
    print("Keep external load running. Manual arm: watch the operator console, mark detection, then reset from the dashboard.")
    trial = ops(f"simulate?service={service}&kind=DEPLOYMENT&duration=120", True)
    ident = trial["id"]
    record = dict(id=ident, start=trial["created"], method=args.method, scenario="DEPLOYMENT",
                  outcome="failed", healthy=0, scheduled=0)
    start = time.monotonic()
    marker = output / f"detected-{ident}.txt"
    print(f"Manual detection marker: [DateTime]::UtcNow.ToString('o') | Set-Content {marker} -Encoding ascii")
    # Keep full observation windows even after a successful intervention.
    try:
        with (output / f"probes-{ident}.jsonl").open("x") as stream:
            for index in range(150):
                deadline = start + index * 2
                time.sleep(max(0, deadline - time.monotonic()))
                record["scheduled"] += 1
                status = "missed"
                if time.monotonic() - deadline < 2:
                    try:
                        http(8080, "products", token)
                        record["healthy"] += 1
                        status = "ok"
                    except HTTPError as exc:
                        status = exc.code
                    except OSError:
                        status = "unreachable"
                stream.write(json.dumps({"observed_at": now(), "status": status}) + "\n")
                stream.flush()
        experiment = next(r for r in history("experiment_results") if r["id"] == ident)
        incident = experiment["incident"]
        record["source"] = experiment["recovery_source"]
        record["verification_observed"] = experiment["recovered"]
        record["platform_detection"] = experiment["detected"]
        if args.method == "manual":
            if marker.exists():
                record["detected"] = marker.read_text().strip()
            actions = [r for r in history("audit_logs") if r["detail"].get("reset") and
                       r["created"] >= record["start"] and r["created"] < trial["expires"]]
        else:
            record["detected"] = experiment["detected"]
            actions = [r for r in history("recovery_actions") if r["incident"] == incident]
        analyses = [r for r in history("root_cause_analyses") if incident and r["incident"] == incident]
        if analyses:
            record["platform_analysis"] = analyses[-1]["created"]
            if args.method == "automatic":
                record["analysis"] = record["platform_analysis"]
        if actions and experiment["reverted"]:
            record["action"] = actions[-1]["created"]
            record["completed"] = experiment["reverted"]
            source = "CLEANUP" if args.method == "manual" else "PLATFORM_ROLLBACK"
            if record["source"] == source and experiment["recovered"] and record.get("detected"):
                record["verified"] = experiment["recovered"]
                record["outcome"] = "success"
    finally:
        record["end"] = now()
        with (output / "trials.jsonl").open("a") as stream:
            stream.write(json.dumps(record) + "\n")
        print("Trial recorded", ident, record["outcome"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("method", choices=["manual", "automatic"])
    run(parser.parse_args())
