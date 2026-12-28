"""Exercise the ASGI boundary with an empty, temporary model store."""
from datetime import datetime, timedelta

from fastapi.testclient import TestClient

from app import main


def test_prediction_aliases_and_validation(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "root", tmp_path)
    with TestClient(main.app) as client:
        assert client.get("/health").json() == {"status": "up"}
        paths = client.get("/openapi.json").json()["paths"]
        sample = {"service": "probe", "features": {"requests": 0, "cpu": None}}
        results = []
        for route in ("/predict", "/detect-anomaly"):
            assert "post" in paths[route]
            response = client.post(route, json=sample)
            assert response.status_code == 200
            results.append(response.json())
            invalid = client.post(route, json={**sample, "service": "../escape"})
            assert invalid.status_code == 422
            assert invalid.json()["detail"][0]["loc"] == ["body", "service"]
        for result in results:
            assert datetime.fromisoformat(result.pop("timestamp")).utcoffset() == timedelta(0)
        assert results[0] == results[1]
        assert results[0]["input_quality"]["traffic"] == "idle"
        assert results[0]["trained"] is False
        assert results[0]["anomaly_score"] is None
        assert results[0]["model_version"] is None
    assert not list(tmp_path.iterdir())
