from pathlib import Path
from datetime import datetime, timezone
import os
import hashlib
import json
import tempfile
from uuid import uuid4
import joblib
import pandas as pd
from sklearn.ensemble import IsolationForest
from sklearn.impute import SimpleImputer
from sklearn.pipeline import make_pipeline
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from typing import Literal
from .risk import FEATURES, clean, assess
from .evaluation import evaluate
from .provenance import (EvaluationValidationError, ModelVersionMismatch, build_measured_report,
                         validate_report)

app = FastAPI()
root = Path(os.getenv("MODEL_DIR", "/models"))
evidence_root = Path(os.getenv("EVALUATION_BUNDLE_DIR", str(Path(__file__).parent.parent / "data/experiments/http-1")))
threshold = float(os.getenv("ANOMALY_THRESHOLD", "0"))


class Sample(BaseModel):
    service: str = Field(pattern=r"^[a-zA-Z0-9-]{1,64}$")
    features: dict[str, float | None]


class Batch(BaseModel):
    samples: list[Sample] = Field(min_length=32, max_length=10000)
    source: Literal["measured-normal", "measured-mixed", "synthetic"]


def frame(rows):
    try:
        return pd.DataFrame([clean(row.features) for row in rows], columns=FEATURES)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@app.get("/health")
def health():
    return {"status": "up"}


@app.post("/train")
def train(batch: Batch):
    service = batch.samples[0].service
    if any(row.service != service for row in batch.samples):
        raise HTTPException(422, "Use a single service")
    data = frame(batch.samples)
    if batch.source == "measured-normal" and (data["up"].ne(1).any() or data["errors"].ne(0).any()):
        raise HTTPException(422, "Require healthy samples with measured zero error rates")
    model = make_pipeline(SimpleImputer(strategy="median", keep_empty_features=True),
                          IsolationForest(n_estimators=120, random_state=42, contamination="auto"))
    split = int(len(data)*.8)
    model.fit(data.iloc[:split])
    calibration = -model.decision_function(data.iloc[split:])
    cutoff = max(threshold, float(calibration.max()))
    meta = dict(service=service, version=datetime.now(timezone.utc).isoformat(),
                source=batch.source, samples=len(data), fitted=split, calibration_samples=len(data)-split, threshold=cutoff, algorithm="Isolation Forest")
    root.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=root, delete=False) as tmp:
        joblib.dump((model, meta), tmp)
    os.replace(tmp.name, root / (service + ".joblib"))
    return meta


@app.get("/model-info")
def info():
    return dict(calibration="chronological-max", models=[joblib.load(p)[1] for p in root.glob("*.joblib")], threshold=threshold)


@app.get("/model-metrics")
def metrics():
    results = []
    evaluations = []
    model_info = info()
    models = model_info["models"]
    for model in models:
        service = model["service"]
        path = root / (service + ".evaluation.json")
        persisted = path.exists()
        try:
            if path.exists():
                try:
                    report = json.loads(path.read_text(encoding="utf-8"))
                except (OSError, json.JSONDecodeError) as exc:
                    raise EvaluationValidationError("Stored evaluation is unreadable or malformed") from exc
                validate_report(report, service, model)
                if report["dataset"]["provenance"]["source"] == "measured-artifact":
                    expected = build_measured_report(evidence_root, service, model)
                    if report != expected:
                        raise EvaluationValidationError("Persisted evaluation differs from validated source evidence")
            elif (evidence_root / "manifest.json").is_file():
                try:
                    manifest = json.loads((evidence_root / "manifest.json").read_text(encoding="utf-8"))
                except (OSError, json.JSONDecodeError) as exc:
                    raise EvaluationValidationError("Evaluation manifest is unreadable or malformed") from exc
                if not isinstance(manifest, dict):
                    raise EvaluationValidationError("Evaluation manifest has an invalid schema")
                if manifest.get("service") != service:
                    evaluations.append(dict(service=service, status="MISSING",
                                            reason="No evaluation artifact is available for this model"))
                    continue
                report = build_measured_report(evidence_root, service, model)
                try:
                    _atomic_json(path, report)
                    persisted = True
                except OSError:
                    persisted = False
            else:
                evaluations.append(dict(service=service, status="UNAVAILABLE",
                                        reason="No packaged evaluation evidence is available"))
                continue
            results.append(report)
            evaluations.append(dict(service=service, status="VALID", persisted=persisted, report=report))
        except ModelVersionMismatch as exc:
            evaluations.append(dict(service=service, status="MISMATCHED_MODEL_VERSION", reason=str(exc)))
        except EvaluationValidationError as exc:
            evaluations.append(dict(service=service, status="INVALID", reason=str(exc)))
    if (evidence_root / "manifest.json").is_file():
        try:
            manifest = json.loads((evidence_root / "manifest.json").read_text(encoding="utf-8"))
            if not isinstance(manifest, dict) or not isinstance(manifest.get("service"), str):
                raise EvaluationValidationError("Invalid manifest service")
            service = manifest["service"]
            if service and service not in {m["service"] for m in models}:
                evaluations.append(dict(service=service, status="MODEL_UNAVAILABLE",
                                        reason="The evaluated model is not present on this server"))
        except (OSError, json.JSONDecodeError, EvaluationValidationError):
            evaluations.append(dict(service="unknown", status="INVALID", reason="Evaluation manifest is malformed"))
    # Validate the archived model against its own archived measurements.
    # Never persist this report in the active model directory.
    history = []
    if (evidence_root / "manifest.json").is_file():
        try:
            archive = json.loads((evidence_root / "models.json").read_text(encoding="utf-8"))
            service = "product-service"
            original = next(m for m in archive["models"] if m["service"] == service)
            active = next((m["version"] for m in models if m["service"] == service), None)
            if original["version"] != active:
                historical = build_measured_report(evidence_root, service, original)
                history.append(dict(service=service, status="VALID", active_version=active, report=historical))
        except (OSError, ValueError, TypeError, KeyError, StopIteration, EvaluationValidationError):
            history.append(dict(service="product-service", status="INVALID",
                                reason="Historical evidence failed validation"))
    return dict(evaluation=results or None, evaluations=evaluations,
                historical_evaluations=history, **model_info)


def _atomic_json(path: Path, value: dict):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_name = None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent, delete=False, mode="w", encoding="utf-8") as tmp:
            tmp_name = tmp.name
            json.dump(value, tmp, allow_nan=False)
            tmp.flush()
            os.fsync(tmp.fileno())
        os.replace(tmp_name, path)
    except OSError:
        if tmp_name:
            Path(tmp_name).unlink(missing_ok=True)
        raise


class Labeled(Sample):
    fault: bool = Field(strict=True)
    observed_at: datetime


@app.post("/evaluate")
def evaluate_batch(rows: list[Labeled]):
    if not 2 <= len(rows) <= 10000 or len({r.service for r in rows}) != 1:
        raise HTTPException(422, "Require 2-10000 rows for one service")
    service = rows[0].service
    path = root / (service + ".joblib")
    if not path.exists():
        raise HTTPException(409, "Train before evaluating")
    model, meta = joblib.load(path)
    scores = -model.decision_function(frame(rows))
    try:
        labelled = [dict(observed_at=r.observed_at.isoformat(), fault=r.fault,
                         anomaly=bool(score > meta.get("threshold", threshold))) for r, score in zip(rows, scores)]
        raw = evaluate(labelled, meta["version"])
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    canonical = json.dumps(labelled, sort_keys=True, separators=(",", ":")).encode("utf-8")
    report = dict(schema_version="signal.ml-evaluation.v1", experiment_id="api-" + uuid4().hex,
                  service=service, model_version=meta["version"],
                  model={"algorithm": meta["algorithm"], "training_source": meta["source"],
                         "training_samples": meta["samples"], "fitted_samples": meta["fitted"],
                         "calibration_samples": meta["calibration_samples"]},
                  threshold=meta.get("threshold", threshold), sample_count=len(labelled),
                  counts=raw.pop("counts"), metrics=raw,
                  dataset={"labelled_observation_windows": len(labelled),
                           "provenance": {"source": "api-labelled-observations",
                                          "observations_sha256": hashlib.sha256(canonical).hexdigest()}},
                  limitations="Evaluation uses caller-supplied labels; inspect experiment design before interpreting results.")
    try:
        validate_report(report, service, meta)
    except EvaluationValidationError as exc:
        raise HTTPException(422, str(exc)) from exc
    _atomic_json(root / (service + ".evaluation.json"), report)
    return report


@app.post("/detect-anomaly")
@app.post("/predict")
def predict(sample: Sample):
    data = frame([sample])
    path = root / (sample.service + ".joblib")
    score, version = None, None
    if path.exists():
        model, meta = joblib.load(path)
        score = -float(model.decision_function(data)[0])
        version = meta["version"]
    anomaly = score is not None and score > meta.get("threshold", threshold)
    risk = assess(sample.service, sample.features, bool(anomaly))
    measured = risk["evidence"]
    missing = [k for k in FEATURES if k not in measured]
    traffic = ("unknown" if "requests" not in measured else
               "idle" if measured["requests"] == 0 else "observed")
    explanation = (f"Isolation Forest score {score:.6g} exceeds cutoff {meta.get('threshold', threshold):.6g}. "
                   "The anomaly adds a 0.70 candidate to the maximum heuristic score. "
                   "No individual feature cause is established." if anomaly else
                   "No anomaly contribution to the heuristic maximum.")
    return dict(**risk, interpretation=explanation,
                input_quality=dict(traffic=traffic, imputed=missing if version else [],
                                   startup=sample.features.get("uptime") < 90 if sample.features.get("uptime") is not None else None),
                risk_score_semantics="heuristic signal score; not a calibrated probability",
                observed_features=sorted(measured),
                missing_features=sorted(k for k in FEATURES if sample.features.get(k) is None),
                anomaly=anomaly if version else None, anomaly_method="Isolation Forest" if version else None,
                anomaly_status="scored" if version else "model-unavailable",
                anomaly_score=score, model_version=version, trained=version is not None,
                threshold=meta.get("threshold", threshold) if version else None)
