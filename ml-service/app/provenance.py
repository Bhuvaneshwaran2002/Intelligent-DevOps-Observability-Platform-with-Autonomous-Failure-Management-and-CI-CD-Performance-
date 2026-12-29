"""Validation and publication of labelled model-evaluation evidence."""
import csv
import hashlib
import json
import math
import re
from datetime import datetime
from pathlib import Path

from .evaluation import evaluate

SCHEMA = "signal.ml-evaluation.v1"
MANIFEST_SCHEMA = "signal.dataset-provenance.v1"
METRICS = ("accuracy", "precision", "recall", "f1", "false_positive_rate", "false_negative_rate")
COUNTS = ("tp", "tn", "fp", "fn")
SHA256 = re.compile(r"^[0-9a-f]{64}$")


class EvaluationValidationError(ValueError):
    pass


class ModelVersionMismatch(EvaluationValidationError):
    pass


def _read_json(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError as exc:
        raise EvaluationValidationError(f"Missing evidence file: {path.name}") from exc
    except (OSError, json.JSONDecodeError) as exc:
        raise EvaluationValidationError(f"Cannot read valid JSON: {path.name}") from exc


def _hash(path: Path) -> str:
    try:
        return hashlib.sha256(path.read_bytes()).hexdigest()
    except OSError as exc:
        raise EvaluationValidationError(f"Missing evidence file: {path.name}") from exc


def metrics_from_counts(counts: dict) -> dict:
    if not isinstance(counts, dict) or set(counts) != set(COUNTS):
        raise EvaluationValidationError("Confusion matrix must contain tp, tn, fp and fn")
    if any(type(counts[k]) is not int or counts[k] < 0 for k in COUNTS):
        raise EvaluationValidationError("Confusion matrix counts must be nonnegative integers")
    tp, tn, fp, fn = (counts[k] for k in COUNTS)

    def ratio(numerator, denominator):
        return numerator / denominator if denominator else None

    return {
        "accuracy": ratio(tp + tn, tp + tn + fp + fn),
        "precision": ratio(tp, tp + fp),
        "recall": ratio(tp, tp + fn),
        "f1": ratio(2 * tp, 2 * tp + fp + fn),
        "false_positive_rate": ratio(fp, fp + tn),
        "false_negative_rate": ratio(fn, fn + tp),
    }


def validate_report(report: dict, service: str, model_meta: dict) -> dict:
    if not isinstance(report, dict) or report.get("schema_version") != SCHEMA:
        raise EvaluationValidationError("Unsupported evaluation schema")
    if not isinstance(report.get("experiment_id"), str) or not report["experiment_id"].strip():
        raise EvaluationValidationError("Evaluation experiment identifier is missing")
    if report.get("service") != service:
        raise EvaluationValidationError("Evaluation service does not match requested service")
    if report.get("model_version") != model_meta.get("version"):
        raise ModelVersionMismatch("Evaluation belongs to another model version")
    model = report.get("model")
    if not isinstance(model, dict) or model.get("algorithm") != model_meta.get("algorithm"):
        raise EvaluationValidationError("Evaluation model provenance is missing or mismatched")
    for field, active_field in (("training_source", "source"), ("training_samples", "samples"),
                                ("fitted_samples", "fitted"), ("calibration_samples", "calibration_samples")):
        if model.get(field) != model_meta.get(active_field):
            raise EvaluationValidationError(f"Evaluation model provenance mismatch: {field}")
    threshold = report.get("threshold")
    if type(threshold) not in (int, float) or not math.isfinite(threshold) or threshold != model_meta.get("threshold"):
        raise EvaluationValidationError("Evaluation threshold does not match the trained model")
    dataset = report.get("dataset")
    if not isinstance(dataset, dict) or type(dataset.get("labelled_observation_windows")) is not int:
        raise EvaluationValidationError("Evaluation dataset provenance is invalid")
    sample_count = report.get("sample_count")
    counts = report.get("counts")
    calculated = metrics_from_counts(counts)
    if type(sample_count) is not int or sample_count <= 0 or sum(counts.values()) != sample_count:
        raise EvaluationValidationError("Evaluation sample count does not match confusion matrix")
    metrics = report.get("metrics")
    if not isinstance(metrics, dict) or set(metrics) != set(METRICS):
        raise EvaluationValidationError("Evaluation metrics are incomplete")
    for key, expected in calculated.items():
        actual = metrics[key]
        if expected is None:
            if actual is not None:
                raise EvaluationValidationError(f"{key} must be null for a zero denominator")
        elif type(actual) not in (int, float) or not math.isfinite(actual) or not math.isclose(actual, expected, rel_tol=1e-10, abs_tol=1e-12):
            raise EvaluationValidationError(f"{key} does not match the confusion matrix")
    provenance = dataset.get("provenance")
    if not isinstance(provenance, dict) or provenance.get("source") not in {"measured-artifact", "api-labelled-observations"}:
        raise EvaluationValidationError("Evaluation provenance source is missing")
    if provenance["source"] == "api-labelled-observations" and not SHA256.fullmatch(str(provenance.get("observations_sha256", ""))):
        raise EvaluationValidationError("Labelled-observation provenance hash is invalid")
    if provenance["source"] == "measured-artifact":
        hashes = provenance.get("files")
        if provenance.get("episode") != report["experiment_id"] or not isinstance(hashes, dict) or not hashes:
            raise EvaluationValidationError("Measured dataset provenance is incomplete")
        if any(not SHA256.fullmatch(str(value)) for value in hashes.values()):
            raise EvaluationValidationError("Measured dataset provenance hash is invalid")
    if dataset.get("labelled_observation_windows") != sample_count:
        raise EvaluationValidationError("Evaluation sample count does not match dataset provenance")
    return report


def _aware_after(value: str, previous: datetime) -> datetime:
    try:
        parsed = datetime.fromisoformat(value)
    except (TypeError, ValueError) as exc:
        raise EvaluationValidationError("Invalid observation timestamp") from exc
    if parsed.tzinfo is None or parsed <= previous:
        raise EvaluationValidationError("Evaluation timestamps must be timezone-aware and strictly increasing after training")
    return parsed


def _build_measured_report(evidence_dir: Path, service: str, model_meta: dict) -> dict:
    """Recompute and validate the packaged http-1 measurements; never trusts stored metrics alone."""
    manifest = _read_json(evidence_dir / "manifest.json")
    if not isinstance(manifest, dict):
        raise EvaluationValidationError("Dataset provenance manifest must be an object")
    if manifest.get("schema_version") != MANIFEST_SCHEMA or manifest.get("experiment_id") != "http-1":
        raise EvaluationValidationError("Unsupported dataset provenance manifest")
    if service != manifest.get("service"):
        raise EvaluationValidationError("No measured evaluation bundle for this service")
    if manifest.get("model_version") != model_meta.get("version"):
        raise ModelVersionMismatch("Bundled evaluation was measured against another model version")
    expected_files = manifest.get("files")
    required_files = {"evaluation.json", "models.json", "baseline.csv", "probes.csv", "samples.csv"}
    if not isinstance(expected_files, dict) or set(expected_files) != required_files:
        raise EvaluationValidationError("Dataset file hashes are missing")
    for filename, expected_hash in expected_files.items():
        if not SHA256.fullmatch(str(expected_hash)) or _hash(evidence_dir / filename) != expected_hash:
            raise EvaluationValidationError(f"Dataset provenance hash mismatch: {filename}")

    raw = _read_json(evidence_dir / "evaluation.json")
    training = _read_json(evidence_dir / "models.json")
    if not isinstance(raw, dict) or not isinstance(training, dict) or not isinstance(training.get("models"), list):
        raise EvaluationValidationError("Evaluation or model provenance has an invalid schema")
    recorded_model = next((m for m in training["models"] if isinstance(m, dict) and m.get("service") == service), None)
    if not recorded_model or raw.get("service") != service or raw.get("version") != recorded_model.get("version"):
        raise EvaluationValidationError("Evaluation and training provenance do not agree")
    for key in ("version", "source", "samples", "fitted", "calibration_samples", "threshold", "algorithm"):
        if recorded_model.get(key) != manifest.get({"version": "model_version", "source": "model_source", "samples": "model_samples", "fitted": "model_fitted_samples"}.get(key, key)):
            raise EvaluationValidationError(f"Model provenance mismatch: {key}")
    if recorded_model.get("version") != model_meta.get("version"):
        raise ModelVersionMismatch("Active model version differs from measured evaluation")
    if recorded_model.get("algorithm") != model_meta.get("algorithm") or recorded_model.get("threshold") != model_meta.get("threshold"):
        raise EvaluationValidationError("Active model algorithm or threshold differs from measured evaluation")

    try:
        with (evidence_dir / "samples.csv").open(newline="", encoding="utf-8") as source:
            samples = list(csv.DictReader(source))
        with (evidence_dir / "probes.csv").open(newline="", encoding="utf-8") as source:
            probes = list(csv.DictReader(source))
        with (evidence_dir / "baseline.csv").open(newline="", encoding="utf-8") as source:
            baseline = list(csv.DictReader(source))
    except OSError as exc:
        raise EvaluationValidationError("Cannot read source datasets") from exc
    labelled = [row for row in samples if row.get("fault", "").strip()]
    if len(labelled) != manifest.get("labelled_observation_windows"):
        raise EvaluationValidationError("Labelled observation-window count does not match manifest")
    training_at = datetime.fromisoformat(model_meta["version"])
    previous = training_at
    observations = []
    for row in labelled:
        at = _aware_after(row["observed_at"], previous)
        previous = at
        if row.get("fault") not in ("True", "False") or row.get("anomaly") not in ("True", "False"):
            raise EvaluationValidationError("Ground-truth and anomaly labels must be boolean")
        score, cutoff = float(row["score"]), float(row["threshold"])
        if not math.isfinite(score) or not math.isfinite(cutoff) or cutoff != model_meta["threshold"]:
            raise EvaluationValidationError("Sample score or threshold is invalid")
        anomaly = row["anomaly"] == "True"
        if anomaly != (score > cutoff):
            raise EvaluationValidationError("Recorded anomaly label does not match score and threshold")
        observations.append({"observed_at": row["observed_at"], "fault": row["fault"] == "True", "anomaly": anomaly})
    calculated = evaluate(observations, model_meta["version"])
    counts = calculated.pop("counts")
    if counts != raw.get("counts"):
        raise EvaluationValidationError("Stored confusion matrix does not match labelled samples")
    for key in METRICS:
        if not math.isclose(calculated[key], raw[key], rel_tol=1e-10, abs_tol=1e-12):
            raise EvaluationValidationError(f"Stored {key} does not match labelled samples")
    statuses = [row.get("http_status") for row in probes]
    if len(probes) != raw.get("probes") or statuses.count("500") != raw.get("http500") or statuses.count("200") != raw.get("http200"):
        raise EvaluationValidationError("Recorded probe totals do not match probes.csv")
    if len(baseline) != manifest.get("baseline_observations"):
        raise EvaluationValidationError("Baseline row count does not match provenance")

    sample_count = len(observations)
    report = {
        "schema_version": SCHEMA,
        "experiment_id": manifest["experiment_id"],
        "service": service,
        "model_version": model_meta["version"],
        "model": {"algorithm": recorded_model["algorithm"], "training_source": recorded_model["source"],
                  "training_samples": recorded_model["samples"], "fitted_samples": recorded_model["fitted"],
                  "calibration_samples": recorded_model["calibration_samples"]},
        "threshold": model_meta["threshold"],
        "sample_count": sample_count,
        "counts": counts,
        "metrics": calculated,
        "dataset": {
            "labelled_observation_windows": sample_count,
            "provenance": {
                "source": "measured-artifact", "episode": manifest["experiment_id"],
                "original_path": "docs/experiments/http-1", "files": expected_files,
                "baseline_observations": len(baseline), "probe_requests": len(probes),
                "episodes": 1, "potentially_overlapping_windows": True,
            },
        },
        "episode": {key: raw[key] for key in ("trial", "started", "reset", "detected", "resolved", "recovery_source", "actions", "http500", "http200", "analysis_at", "rca") if key in raw},
        "limitations": manifest["limitations"],
    }
    return validate_report(report, service, model_meta)


def build_measured_report(evidence_dir: Path, service: str, model_meta: dict) -> dict:
    try:
        return _build_measured_report(evidence_dir, service, model_meta)
    except EvaluationValidationError:
        raise
    except (OSError, ValueError, TypeError, KeyError, AttributeError, OverflowError) as exc:
        raise EvaluationValidationError("Evaluation evidence is malformed or inconsistent") from exc
