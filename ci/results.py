"""Publish only counts and anonymous case outcomes. No properties, stdout or failure bodies."""
import glob
import os
import re
import sys
from pathlib import Path
import xml.etree.ElementTree as ET

out = Path("ci-results")
out.mkdir(exist_ok=True)
name, pattern, minimum = sys.argv[1:]
cases = []
if name in ("filters","contracts"):
    text = Path(pattern).read_text(encoding="utf-8-sig")
    if name == "filters":
        count = int(re.search(r"(?m)\bpass (\d+)", text)[1])
    else:
        count = len(re.findall("^PASS ", text, re.M))
    cases = ["passed"] * count
else:
    for filename in sorted(glob.glob(pattern)):
        for case in ET.parse(filename).iter("testcase"):
            cases.append(next((s for s in ("failure","error","skipped") if case.find(s) is not None), "passed"))
suite = ET.Element("testsuite", name=name, tests=str(len(cases)), failures=str(cases.count("failure")),
                   errors=str(cases.count("error")), skipped=str(cases.count("skipped")))
for i, state in enumerate(cases, 1):
    case = ET.SubElement(suite, "testcase", name=f"case-{i}", classname=name)
    if state != "passed":
        ET.SubElement(case, state)
ET.ElementTree(suite).write(out / (name+".xml"), encoding="utf8", xml_declaration=True)
with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf8") as output:
    print(f"count={cases.count('passed')}/{len(cases)}", file=output)
if len(cases) < int(minimum) or any(state != "passed" for state in cases):
    sys.exit("Insufficient, failed or skipped tests")
