import json
import shutil

import joblib
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import main
from app.provenance import (EvaluationValidationError, ModelVersionMismatch,
                            build_measured_report, metrics_from_counts, validate_report)

BUNDLE = main.evidence_root


def model_meta():
    return next(m for m in json.loads((BUNDLE / "models.json").read_text())["models"]
                if m["service"] == "product-service")


def test_valid_measured_evaluation_recomputes_from_labelled_dataset():
    report = build_measured_report(BUNDLE, "product-service", model_meta())
    assert report["sample_count"] == 17
    assert report["counts"] == {"tp": 3, "tn": 11, "fp": 1, "fn": 2}
    assert report["metrics"]["accuracy"] == pytest.approx(0.8235294117647058)
    assert report["metrics"]["precision"] == pytest.approx(0.75)
    assert report["metrics"]["recall"] == pytest.approx(0.6)
    assert report["metrics"]["f1"] == pytest.approx(2 / 3)
    assert report["metrics"]["false_positive_rate"] == pytest.approx(1 / 12)
    assert report["metrics"]["false_negative_rate"] == pytest.approx(0.4)
    assert report["dataset"]["provenance"]["episodes"] == 1


def test_measured_window_count_is_a_dataset_integer_after_serialization():
    report = build_measured_report(BUNDLE, "product-service", model_meta())
    dataset = json.loads(json.dumps(report))["dataset"]
    assert type(dataset["labelled_observation_windows"]) is int
    assert dataset["labelled_observation_windows"] == report["sample_count"] == 17
    assert "labelled_observation_windows" not in dataset["provenance"]


def test_missing_and_tampered_evidence_are_rejected(tmp_path):
    with pytest.raises(EvaluationValidationError, match="Missing evidence"):
        build_measured_report(tmp_path, "product-service", model_meta())
    copy = tmp_path / "http-1"
    shutil.copytree(BUNDLE, copy)
    (copy / "samples.csv").write_text("corrupt\n", encoding="utf-8")
    with pytest.raises(EvaluationValidationError, match="hash mismatch"):
        build_measured_report(copy, "product-service", model_meta())


def test_model_version_mismatch_is_not_associated():
    active = {**model_meta(), "version": "2026-12-18T00:00:00+00:00"}
    with pytest.raises(ModelVersionMismatch):
        build_measured_report(BUNDLE, "product-service", active)


def test_evaluation_service_identity_must_match_bundle():
    with pytest.raises(EvaluationValidationError, match="service"):
        build_measured_report(BUNDLE, "api-gateway", model_meta())


def test_invalid_schema_and_confusion_matrix_are_rejected():
    with pytest.raises(EvaluationValidationError, match="schema"):
        validate_report({}, "product-service", model_meta())
    with pytest.raises(EvaluationValidationError, match="nonnegative integers"):
        metrics_from_counts({"tp": 1.5, "tn": 0, "fp": 0, "fn": 1})
    report = build_measured_report(BUNDLE, "product-service", model_meta())
    report["counts"]["tp"] += 1
    with pytest.raises(EvaluationValidationError):
        validate_report(report, "product-service", model_meta())


def test_metric_calculation_and_zero_denominators():
    values = metrics_from_counts({"tp": 3, "tn": 11, "fp": 1, "fn": 2})
    assert values["accuracy"] == pytest.approx(14 / 17)
    assert values["false_positive_rate"] == pytest.approx(1 / 12)
    empty_prediction = metrics_from_counts({"tp": 0, "tn": 4, "fp": 0, "fn": 2})
    assert empty_prediction["precision"] is None
    assert empty_prediction["f1"] == 0
    report = build_measured_report(BUNDLE, "product-service", model_meta())
    report["counts"] = {"tp": 0, "tn": 4, "fp": 0, "fn": 2}
    report["metrics"] = empty_prediction
    report["sample_count"] = 6
    report["dataset"]["labelled_observation_windows"] = 6
    report["dataset"]["provenance"] = {"source": "api-labelled-observations", "observations_sha256": "0" * 64}
    assert validate_report(report, "product-service", model_meta())["metrics"]["precision"] is None


def test_model_metrics_api_validates_and_persists_matching_bundle(tmp_path, monkeypatch):
    meta = model_meta()
    monkeypatch.setattr(main, "root", tmp_path)
    monkeypatch.setattr(main, "evidence_root", BUNDLE)
    joblib.dump((None, meta), tmp_path / "product-service.joblib")
    client = TestClient(main.app)
    response = client.get("/model-metrics")
    assert response.status_code == 200
    body = response.json()
    assert body["evaluations"][0]["status"] == "VALID"
    assert body["evaluation"][0]["model_version"] == meta["version"]
    assert body["evaluations"][0]["persisted"] is True
    path = tmp_path / "product-service.evaluation.json"
    assert json.loads(path.read_text(encoding="utf-8")) == body["evaluation"][0]
    assert client.get("/model-metrics").json()["evaluations"] == body["evaluations"]


def test_model_metrics_api_reports_mismatched_version(tmp_path, monkeypatch):
    meta = {**model_meta(), "version": "2026-12-18T00:00:00+00:00"}
    monkeypatch.setattr(main, "root", tmp_path)
    monkeypatch.setattr(main, "evidence_root", BUNDLE)
    joblib.dump((None, meta), tmp_path / "product-service.joblib")
    body = TestClient(main.app).get("/model-metrics").json()
    assert body["evaluation"] is None
    assert body["evaluations"][0]["status"] == "MISMATCHED_MODEL_VERSION"
    archived = body["historical_evaluations"][0]
    assert archived["active_version"] == meta["version"]
    assert archived["report"]["model_version"] == model_meta()["version"]
    assert archived["report"]["counts"] == {"tp": 3, "tn": 11, "fp": 1, "fn": 2}
    assert not (tmp_path / "product-service.evaluation.json").exists()


def test_corrupt_history_is_never_served(tmp_path, monkeypatch):
    copy = tmp_path / "archive"
    shutil.copytree(BUNDLE, copy)
    (copy / "samples.csv").write_text("corrupt")
    monkeypatch.setattr(main, "root", tmp_path)
    monkeypatch.setattr(main, "evidence_root", copy)
    row = main.metrics()["historical_evaluations"][0]
    assert row["status"] == "INVALID" and "report" not in row


def test_model_metrics_api_distinguishes_invalid_and_unavailable(tmp_path, monkeypatch):
    meta = model_meta()
    model_root = tmp_path / "models"
    model_root.mkdir()
    joblib.dump((None, meta), model_root / "product-service.joblib")
    (model_root / "product-service.evaluation.json").write_text("{bad json", encoding="utf-8")
    monkeypatch.setattr(main, "root", model_root)
    monkeypatch.setattr(main, "evidence_root", BUNDLE)
    invalid = TestClient(main.app).get("/model-metrics").json()
    assert invalid["evaluations"][0]["status"] == "INVALID"

    monkeypatch.setattr(main, "evidence_root", tmp_path / "no-evidence")
    (model_root / "product-service.evaluation.json").unlink()
    unavailable = TestClient(main.app).get("/model-metrics").json()
    assert unavailable["evaluations"][0]["status"] == "UNAVAILABLE"


class FixedScores:
    def decision_function(self, frame):
        return np.array([-0.1, -0.2, -0.2, -0.1][:len(frame)])


def test_evaluation_api_returns_validated_versioned_report(tmp_path, monkeypatch):
    meta = {**model_meta(), "version": "2026-12-17T13:00:00+00:00", "threshold": 0.15}
    monkeypatch.setattr(main, "root", tmp_path)
    joblib.dump((FixedScores(), meta), tmp_path / "product-service.joblib")
    rows = [
        {"service": "product-service", "features": {"cpu": 0.1}, "fault": False, "observed_at": f"2026-12-17T13:00:0{i+1}+00:00"}
        for i in range(2)
    ] + [
        {"service": "product-service", "features": {"cpu": 0.1}, "fault": True, "observed_at": f"2026-12-17T13:00:0{i+1}+00:00"}
        for i in range(3, 5)
    ]
    response = TestClient(main.app).post("/evaluate", json=rows)
    assert response.status_code == 200, response.text
    report = response.json()
    assert report["schema_version"] == "signal.ml-evaluation.v1"
    assert report["model_version"] == meta["version"]
    assert report["dataset"]["provenance"]["source"] == "api-labelled-observations"
    assert len(report["dataset"]["provenance"]["observations_sha256"]) == 64
    assert validate_report(report, "product-service", meta)


def test_idle_prediction_explains_heuristic_without_inventing_feature_causes(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "root", tmp_path)
    meta = {**model_meta(), "threshold": -1.0}
    joblib.dump((FixedScores(), meta), tmp_path / "product-service.joblib")
    result = main.predict(main.Sample(service="product-service",
                                     features={"requests": 0, "up": 1, "uptime": 18}))
    assert result["risk_score"] == .7
    assert "0.70" in result["interpretation"]
    assert result["input_quality"]["traffic"] == "idle"
    assert result["input_quality"]["startup"]
    assert "latency" in result["input_quality"]["imputed"]
    assert "uptime" not in result["observed_features"]


def test_prediction_separates_heuristic_risk_from_isolation_forest(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "root", tmp_path)
    sample = main.Sample(service="product-service", features={"cpu": 0.1, "up": 1, "errors": 0})
    untrained = main.predict(sample)
    assert untrained["method"] == "heuristic-v1"
    assert untrained["risk_score_semantics"].startswith("heuristic")
    assert untrained["anomaly_status"] == "model-unavailable"
    assert untrained["anomaly"] is None
    assert untrained["anomaly_score"] is None
    assert "memory" in untrained["missing_features"]

    meta = {**model_meta()}
    joblib.dump((FixedScores(), meta), tmp_path / "product-service.joblib")
    trained = main.predict(sample)
    assert trained["method"] == "heuristic-v1"
    assert trained["anomaly_method"] == "Isolation Forest"
    assert trained["model_version"] == meta["version"]
    assert trained["anomaly_score"] is not None


@pytest.mark.parametrize("payload", [[], {"service": []}])
def test_invalid_manifest_shape_without_models_is_reported(tmp_path, monkeypatch, payload):
    monkeypatch.setattr(main, "root", tmp_path)
    monkeypatch.setattr(main, "evidence_root", tmp_path)
    (tmp_path / "manifest.json").write_text(json.dumps(payload), encoding="utf-8")
    response = TestClient(main.app).get("/model-metrics")
    assert response.status_code == 200
    assert response.json()["evaluations"][0]["status"] == "INVALID"
    assert response.json()["evaluation"] is None
