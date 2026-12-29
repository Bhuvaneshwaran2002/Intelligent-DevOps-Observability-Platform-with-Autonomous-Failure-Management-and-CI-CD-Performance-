"""Fail if offline POM analysis omitted a Maven-resolved runtime coordinate."""
import json
import sys
from pathlib import Path


def dependencies(node):
    for child in node.get("children", []):
        yield f"{child['groupId']}:{child['artifactId']}", child["version"]
        yield from dependencies(child)


tree, report = (json.loads(Path(arg).read_text(encoding="utf-8")) for arg in sys.argv[1:])
expected = set(dependencies(tree))
if not expected:
    sys.exit("Empty Maven runtime dependency graph")

for result in report["Results"]:
    for item in result.get("Vulnerabilities", []):
        print(result["Target"], item["PkgName"], item["InstalledVersion"],
              item["VulnerabilityID"], item["Severity"], item.get("FixedVersion") or "no listed fix")

pom, = (result for result in report["Results"]
        if result["Target"] == "platform-backend/pom.xml" and result["Type"] == "pom")
scanned = {(pkg["Name"], pkg["Version"]) for pkg in pom["Packages"]}
missing = sorted(expected - scanned)
if missing:
    sys.exit("Missing from Trivy POM inventory:\n" + "\n".join(f"{n}@{v}" for n, v in missing))
print(f"Verified all {len(expected)} Maven runtime coordinates in Trivy's POM inventory.")
