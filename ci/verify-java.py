"""Validate the packaged servlet stack, independently of declared BOM versions."""
from pathlib import Path
import re
import sys
from zipfile import ZipFile

artifact = Path("platform-backend/target/observer-1.jar")
with ZipFile(artifact) as jar:
    libs = [name.removeprefix("BOOT-INF/lib/") for name in jar.namelist()
            if name.startswith("BOOT-INF/lib/") and name.endswith(".jar")]


def versions(module):
    pattern = re.compile(re.escape(module) + r"-(\d[^/]*)\.jar")
    return [m[1] for name in libs if (m := pattern.fullmatch(name))]


expected = {
    "spring-boot": "4.1.4",
    "spring-security-core": "7.1.4",
    "spring-cloud-gateway-server-webmvc": "5.0.6",
    "springdoc-openapi-starter-webmvc-ui": "3.2.0",
}
for module in ("aop", "beans", "context", "core", "expression", "jdbc", "orm",
               "tx", "web", "webmvc"):
    expected["spring-" + module] = "7.0.12"

errors = []
for module, version in expected.items():
    if versions(module) != [version]:
        errors.append(f"{module} expected {version}, found {versions(module)}")
for module in (
    "jackson-databind",
    "tomcat-embed-core",
    "postgresql",
    "flyway-core",
    "hibernate-core",
    "micrometer-core",
    "opentelemetry-api",
    "bcprov-jdk18on",
):
    print(module, versions(module))
if not any(v.startswith("3.") for v in versions("jackson-databind")):
    errors.append("Missing Jackson 3 databind")
if errors:
    sys.exit("\n".join(errors))
print("Packaged Spring MVC dependency versions verified")
