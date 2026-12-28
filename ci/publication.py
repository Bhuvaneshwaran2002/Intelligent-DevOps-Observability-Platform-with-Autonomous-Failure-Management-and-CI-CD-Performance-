"""Offline preflight. Report file name, location and rule only, never matched text."""
import argparse
import hashlib
import json
import re
import tempfile
import subprocess
import sys
from pathlib import Path

RULES = {
    "private key": rb"-----BEGIN (?:\w+ )*PRIVATE KEY-----",
    "cloud key": rb"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|AIza[\w-]{35}",
    "provider token": rb"(?:gh[pousr]_|github_pat_|glpat-|xox[baprs]-|sk-(?:live-|proj-)?)[\w-]{20,}",
    "JWT": rb"eyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}",
    "auth header": rb"(?:Bearer|Basic)\s+[a-z0-9+/_.=-]{12,}",
    "credential URL": rb"\w+://[^\s/'\"]+:[^\s/'\"@]+@",
    "literal assignment": rb"""(?:password|passwd|api[_-]?key|access[_-]?token|client[_-]?secret|jwt[_-]?secret|sessionid|cookie)['"]?\s*[:=]\s*['"]?[a-z0-9+/_.-]{12,}['"]?(?:[,;\s]|$)""",
    "local profile": rb"[a-z]:[\\/]+users[\\/]+[^\\/]+[\\/]",
}
PRIVATE = re.compile(r"(^|/)(?:\.env(?:\..*)?|\.npmrc|\.netrc|.*\.(?:pem|p12|pfx|jks|key|joblib|sqlite|db)|(?:cookies|session|storageState|auth)\.json)$", re.I)


def git(*args):
    return subprocess.check_output(["git", *args])


def inspect(name, data, source):
    hits = 0
    if PRIVATE.search(name) and Path(name).name != ".env.example":
        print(source, name, "private file type")
        return 1
    for rule, pattern in RULES.items():
        for match in re.finditer(pattern, data, re.I):
            print(source, name, data.count(b"\n", 0, match.start()) + 1, rule)
            hits += 1
    return hits


def snapshot(indexed, others):
    """Copy index blobs and prospective Git-normalized additions without staging."""
    if git("rev-parse", "--show-prefix").strip():
        raise SystemExit("Run from the repository root")
    for item in git("ls-files", "--stage", "-z").split(b"\0"):
        if item and not item.startswith((b"100644 ", b"100755 ")):
            raise SystemExit("Review nonregular index entry")
    root = Path(".verify")
    if root.resolve() != Path.cwd() / root:
        raise SystemExit("Unsafe verification directory")
    root.mkdir(exist_ok=True)
    out = Path(tempfile.mkdtemp(prefix="publication-", dir=root))
    names = sorted(others)
    if any("\n" in n or "\r" in n for n in names):
        raise SystemExit("Unsupported filename")
    # Git applies path-specific attributes. No -w, so this never writes Git objects.
    hashes = subprocess.run(["git", "hash-object", "--stdin-paths"],
                            input=b"".join(n.encode() + b"\n" for n in names),
                            stdout=subprocess.PIPE, check=True).stdout.splitlines()
    expected = dict(zip(names, hashes, strict=True))
    largest = 0
    for name in sorted(indexed | others):
        path = Path(name)
        if path.is_absolute() or ".." in path.parts or not path.resolve().is_relative_to(Path.cwd()):
            raise SystemExit("Unsafe publication path")
        if name in indexed:
            data = git("show", ":" + name)
        else:
            data = path.read_bytes()
            for candidate in (data, data.replace(b"\r\n", b"\n")):
                if git_blob_id(candidate) == expected[name]:
                    data = candidate
                    break
            else:
                raise SystemExit("Unverified Git conversion for " + name)
        if len(data) >= 50 * 1024 * 1024:
            raise SystemExit("Review large file " + name)
        largest = max(largest, len(data))
        dest = out / path
        dest.parent.mkdir(parents=True, exist_ok=True)
        with dest.open("xb") as target:
            target.write(data)

    for required in (".env.example", ".gitattributes", ".github/workflows/check.yml",
                     "platform-backend/pom.xml", "dashboard/package-lock.json",
                     "ml-service/requirements.txt", "ml-service/requirements-runtime.txt",
                     "legacy/grafana-dashboard/package-lock.json", "README.md",
                     "scripts/run-regression.ps1", "infrastructure/helm/Chart.yaml"):
        if not (out / required).is_file():
            raise SystemExit("Missing " + required)
    original = out / "docs/experiments/http-1"
    bundled = out / "ml-service/data/experiments/http-1"
    manifest = (bundled / "manifest.json").read_bytes()
    pins = json.loads(manifest)["files"]
    if set(pins) != {"baseline.csv", "samples.csv", "probes.csv", "models.json", "evaluation.json"}:
        raise SystemExit("Unexpected evidence inventory")
    for directory in (original, bundled):
        for name, digest in pins.items():
            if hashlib.sha256((directory / name).read_bytes()).hexdigest() != digest:
                raise SystemExit("Evidence hash mismatch for " + name)
    print(f"Files {len(indexed | others)}, largest {largest} bytes, evidence hashes 10/10")
    print(out)


def git_blob_id(data):
    return hashlib.sha1(f"blob {len(data)}\0".encode() + data, usedforsecurity=False).hexdigest().encode()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--snapshot", action="store_true", help="Create a clean scan directory under .verify")
    args = parser.parse_args()
    indexed = set(git("ls-files", "-z").decode().strip("\0").split("\0")) - {""}
    others = set(git("ls-files", "--others", "--exclude-standard", "-z").decode().strip("\0").split("\0")) - {""}
    errors = 0
    for name in sorted(indexed | others):
        path = Path(name)
        if path.is_symlink() or not path.resolve().is_relative_to(Path.cwd()):
            print("Review symlink", name)
            errors += 1
        elif path.is_file():
            errors += inspect(name, path.read_bytes(), "worktree")
        if name in indexed:
            errors += inspect(name, git("show", ":" + name), "index")
    print(f"Index {len(indexed)}, untracked {len(others)}, flags {errors}")
    if not errors and args.snapshot:
        snapshot(indexed, others)
    sys.exit(int(errors != 0))
