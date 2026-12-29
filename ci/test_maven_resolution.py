"""Regression cases for Maven diagnostics, process status and Trivy coverage."""
import contextlib
import io
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from resolve_maven import run_checked


class MavenGate(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)

    def replay(self, warning):
        command = [sys.executable, "-c", "import sys; print(sys.argv[1]); print('[INFO] BUILD SUCCESS')", warning]
        with contextlib.redirect_stdout(io.StringIO()):
            run_checked(command, self.root / "resolve.log")

    def test_observed_prefix_warnings(self):
        for feed in (
            "flyway-community-db-support (https://maven.pkg.github.com/flyway/flyway-community-db-support)",
            "MavenFeed (https://red-gate.pkgs.visualstudio.com/MavenFeed/_packaging/MavenFeed/maven/v1/)",
        ):
            with self.subTest(feed=feed):
                self.replay(f"[WARNING] Could not transfer metadata /.meta/prefixes.txt from/to {feed}: HTTP Status: 401")

    def test_resolution_diagnostics_after_successful_exit(self):
        for message in (
            "The POM for org.example:child:jar:1 is missing, no dependency information available",
            "The POM for org.example:child:jar:1 is invalid, transitive dependencies will not be available",
            "Non-resolvable parent POM for org.example:child:1",
            "Failed to read artifact descriptor for org.example:child:jar:1",
            "Could not find artifact org.example:child:jar:1 in ci-central",
            "Could not transfer artifact org.example:child:pom:1: HTTP Status: 401",
            "Could not transfer metadata org.example:child/maven-metadata.xml: HTTP Status: 401",
            "Could not transfer metadata /.meta/prefixes.txt from/to MavenFeed "
            "(https://red-gate.pkgs.visualstudio.com/MavenFeed/_packaging/MavenFeed/maven/v1/): HTTP Status: 429",
        ):
            with self.subTest(message=message), self.assertRaisesRegex(SystemExit, "resolution failure"):
                self.replay("[WARNING] " + message)

    def test_actual_maven_failure(self):
        pom = self.root / "pom.xml"
        pom.write_text("<project>")
        with contextlib.redirect_stdout(io.StringIO()), self.assertRaises(SystemExit) as failure:
            run_checked([shutil.which("mvn"), "-B", "-o", "-f", str(pom),
                         f"-Dmaven.repo.local={self.root / 'repo'}", "validate"], self.root / "failure.log")
        self.assertIsInstance(failure.exception.code, int)
        self.assertNotEqual(failure.exception.code, 0)

    def test_complete_and_incomplete_inventory(self):
        self.replay("[INFO] Resolved artifacts")
        child = {"groupId": "test", "artifactId": "transitive", "version": "2"}
        tree = {"children": [{"groupId": "test", "artifactId": "direct", "version": "1", "children": [child]}]}
        packages = [{"Name": "test:direct", "Version": "1"}, {"Name": "test:transitive", "Version": "2"}]
        tree_path, report_path = self.root / "tree.json", self.root / "fs.json"
        tree_path.write_text(json.dumps(tree))
        for inventory in (packages, packages[:1]):
            report_path.write_text(json.dumps({"Results": [{"Target": "platform-backend/pom.xml",
                                                            "Type": "pom", "Packages": inventory}]}))
            result = subprocess.run([sys.executable, str(Path(__file__).with_name("check-maven-scan.py")),
                                     tree_path, report_path], capture_output=True, text=True)
            if len(inventory) == 2:
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertIn("Verified all 2", result.stdout)
            else:
                self.assertNotEqual(result.returncode, 0)
                self.assertIn("test:transitive@2", result.stderr)


if __name__ == "__main__":
    unittest.main()
