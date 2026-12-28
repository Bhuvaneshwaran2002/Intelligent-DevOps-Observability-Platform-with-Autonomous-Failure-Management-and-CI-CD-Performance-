def test_train(tmp_path, monkeypatch):
    from app import main
    monkeypatch.setattr(main, "root", tmp_path)
    rows = [main.Sample(service="orders", features={"cpu": n / 100}) for n in range(40)]
    assert not main.predict(rows[0])["trained"]
    main.train(main.Batch(samples=rows, source="synthetic"))
    assert main.predict(rows[0])["anomaly_score"] is not None
    assert main.info()["models"][0]["samples"] == 40
