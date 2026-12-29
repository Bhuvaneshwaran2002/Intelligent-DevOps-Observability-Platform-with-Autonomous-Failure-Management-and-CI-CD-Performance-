"""Resolve the security scan inputs, retaining both Maven status and diagnostics."""
import argparse
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path


PREFIX_WARNING = "[WARNING] Could not transfer metadata /.meta/prefixes.txt from/to "
OPTIONAL_WARNINGS = {
    PREFIX_WARNING + "flyway-community-db-support "
    "(https://maven.pkg.github.com/flyway/flyway-community-db-support): HTTP Status: 401",
    PREFIX_WARNING + "MavenFeed "
    "(https://red-gate.pkgs.visualstudio.com/MavenFeed/_packaging/MavenFeed/maven/v1/): HTTP Status: 401",
}
RESOLUTION_FAILURE = re.compile(
    r"\[ERROR\]|POM .* (missing|invalid)|non-resolvable (parent|import) POM|"
    r"failed to (read artifact descriptor|resolve|transfer|download|collect)|"
    r"could not (resolve|transfer|find artifact)|unresolved dependenc|"
    r"checksum validation failed", re.IGNORECASE
)


def run_checked(command, log):
    bad_diagnostic = False
    with log.open("w", encoding="utf-8") as output, subprocess.Popen(
        command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        text=True, encoding="utf-8", errors="replace",
    ) as process:
        with process.stdout:
            for line in process.stdout:
                sys.stdout.write(line)
                output.write(line)
                if line.rstrip("\r\n") not in OPTIONAL_WARNINGS and RESOLUTION_FAILURE.search(line):
                    bad_diagnostic = True
        status = process.wait()
    if status:
        raise SystemExit(status)
    if bad_diagnostic:
        raise SystemExit(f"Maven reported a resolution failure in {log}")


def main():
    work = Path(os.environ["RUNNER_TEMP"])
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--local-repo", type=Path, default=Path.home() / ".m2" / "repository")
    repo = parser.parse_args().local_repo.resolve()
    mvn = shutil.which("mvn")
    if not mvn:
        sys.exit("Maven executable missing")
    args = [mvn, "-B", "-ntp", "-s", "ci/maven-settings.xml", "-f",
            "platform-backend/pom.xml", f"-Dmaven.repo.local={repo}"]
    plugin = "org.apache.maven.plugins:maven-dependency-plugin:3.10.0"
    run_checked(args + ["-Dmaven.resolver.transport=native",
                        "-Daether.connector.http.retryHandler.count=2",
                        "-Daether.connector.http.retryHandler.intervalMax=60000",
                        plugin + ":resolve"], work / "maven-resolve.log")
    run_checked(args + ["-o", plugin + ":tree", "-Dscope=runtime", "-DoutputType=json",
                        f"-DoutputFile={work / 'maven-tree.json'}"], work / "maven-tree.log")


if __name__ == "__main__":
    main()
