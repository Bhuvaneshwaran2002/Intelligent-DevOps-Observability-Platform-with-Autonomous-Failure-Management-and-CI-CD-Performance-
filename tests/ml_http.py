"""Run the updated FastAPI module on an ephemeral loopback socket with persisted lab models."""
import json
import os
import socket
import sys
import threading
import time
from pathlib import Path
from urllib.request import urlopen, Request

import uvicorn

base = Path("research-local").resolve()
os.environ["MODEL_DIR"] = str(base/"models")
sys.path.insert(0, str(Path("ml-service").resolve()))
from app.main import app

config = uvicorn.Config(app, log_level="warning")
server = uvicorn.Server(config)
with socket.socket() as sock:
    sock.bind(("127.0.0.1",0))
    sock.listen(8)
    thread = threading.Thread(target=server.run, kwargs={"sockets":[sock]}, daemon=True)
    thread.start()
    try:
        for _ in range(200):
            if server.started:
                break
            time.sleep(.05)
        assert server.started
        def read(route, payload=None):
            request = Request("http://127.0.0.1:%s/%s"%(sock.getsockname()[1],route),
                              None if payload is None else json.dumps(payload).encode(),
                              {"Content-Type":"application/json"})
            with urlopen(request, timeout=10) as response:
                return json.load(response)
        assert read("health")["status"]=="up"
        models=read("model-info")["models"]
        assert len(models)==5
        for model in models:
            sample=json.loads((base/(model["service"]+".json")).read_text())[-1]
            result=read("predict",sample)
            assert result["trained"] and result["model_version"]==model["version"]
        assert read("model-metrics")["evaluation"][0]["service"]=="product-service"
        test=json.loads((base/"approved-trial.json").read_text())
        peak=max(test["samples"],key=lambda r:r["features"].get("errors",0))
        result=read("detect-anomaly",peak)
        print("HTTP: five model reloads and predictions, held-out metrics, peak risk",result["risk_level"],"anomaly",result["anomaly"])
    finally:
        server.should_exit=True
        thread.join(timeout=5)
