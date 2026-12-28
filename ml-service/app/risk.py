from datetime import datetime, timezone
from math import isfinite

FEATURES = ("cpu", "memory", "latency", "requests", "errors", "restarts", "jvm", "up", "db_errors")


def clean(features):
    result = {}
    for name in FEATURES:
        value = features.get(name)
        if value is None:
            continue
        value = float(value)
        if not isfinite(value) or value < 0 or (name in {"cpu", "memory", "errors", "up", "db_errors"} and value > 1):
            raise ValueError(name)
        result[name] = value
    if not result:
        raise ValueError("No usable features")
    return result


def assess(service, features, anomaly=False):
    f = clean(features)
    risks = {
        "CPU overload": f.get("cpu", 0),
        "Memory exhaustion": f.get("memory", 0),
        "Service crash": max(1 - f.get("up", 1), min(1, f.get("restarts", 0) / 5)),
        "API errors": min(1, f.get("errors", 0) * 3),
        "Database connectivity": f.get("db_errors", 0),
        "High latency": min(1, f.get("latency", 0) / 2),
        "Unusual telemetry": 0.7 if anomaly else 0,
    }
    cause = max(risks, key=risks.get)
    score = risks[cause]
    return dict(service=service, failure_type=cause if score else "No elevated signal",
                risk_score=score, risk_level=("Low", "Medium", "High", "Critical")[sum(score >= x for x in (.35, .65, .9))],
                evidence=f, risk_components=risks, method="heuristic-v1", timestamp=datetime.now(timezone.utc).isoformat())
