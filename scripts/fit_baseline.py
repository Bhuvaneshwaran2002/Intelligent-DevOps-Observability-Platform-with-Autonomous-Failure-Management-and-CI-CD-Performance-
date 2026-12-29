"""Run from repository root with the ML dependencies. Uses the same train function as FastAPI."""
import json, os, sys
from pathlib import Path

base = Path("research-local").resolve()
os.environ["MODEL_DIR"] = str(base/"models")
sys.path.insert(0,str(Path("ml-service").resolve()))
from app import main

for path in sorted(base.glob("*.json")):
    if path.stem not in ("api-gateway","product-service","order-service","payment-service","user-service"):
        continue
    rows=json.loads(path.read_text())
    if len(rows)<40 or any(x["captured"]>=y["captured"] for x,y in zip(rows,rows[1:])):
        raise ValueError("Insufficient or unordered baseline")
    meta=main.train(main.Batch(samples=rows,source="measured-normal"))
    print(meta,flush=True)
    prediction=main.predict(main.Sample(**rows[-1]))
    assert prediction["trained"] and prediction["model_version"]==meta["version"]
(base/"model-info.json").write_text(json.dumps(main.info(),indent=2))
