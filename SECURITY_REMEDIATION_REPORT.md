# Security remediation report

## Phase 7.4.1 · 28 December 2026

The first hosted run on `phase7-integration` at `c07e6ea` failed two of nine jobs. The GitHub jobs API and both decoded job logs were inspected. The Actions summary completed successfully and reported the failures. [Run 52270198016](https://github.com/Bhuvaneshwaran2002/Intelligent-DevOps-Observability-Platform-with-Autonomous-Failure-Management-and-CI-CD-Performance-/actions/runs/52270198016)

| Scan or stage | First hosted result | Remediation worktree |
|---|---|---|
| Publication and dependency security, job 161645006168 | FAIL at Trivy FS. Maven Central returned 429 for `com/fasterxml/oss-parent/75/oss-parent-75.pom` with Retry-After 1800. | Dependency resolution and offline Maven tree PASS locally. Fresh Trivy FS execution BLOCKED. |
| Java packaged dependencies and Java runtime image | PASS | Packaged dependency version checks PASS locally. Fresh Java image scan NOT EXECUTED. |
| ML runtime | FAIL, Debian 13.8, 53 HIGH / 0 CRITICAL | Ubuntu 24.04 with distro Python 3.12. After counts unknown. |
| Dashboard runtime | FAIL, Alpine 3.21.3, 77 HIGH / 3 CRITICAL | Nginx 1.30.9 stable on Alpine 3.24 slim. After counts unknown. |

Docker job 161645626611 completed preparation, builds, isolated integration and cleanup before the image gates failed. The build log resolved `python:3.12-slim@sha256:df5f432ededef71dda688441d1e57f631b2427541ac6cce5cf65da41745d3f76` and `nginx:1.27-alpine@sha256:65645c7bb6a0661892a8b03b89d0743208a18dd2f3f17a54ef4b76fb8e2f2a10`. New base digests, installed package inventories and updated counts require a candidate build. [Docker job log](https://github.com/Bhuvaneshwaran2002/Intelligent-DevOps-Observability-Platform-with-Autonomous-Failure-Management-and-CI-CD-Performance-/actions/runs/52270198016/job/161645626611)

**ML.** The 53 rows span 21 OS packages. Debian marked 52 affected and deferred one perl-base fix. Every fixed-version cell was empty. Many rows share source packages such as util-linux and glibc. Updating the same Debian image alone offered no evidenced fix for those rows. The candidate uses the Ubuntu LTS glibc runtime, installs vendor updates, and takes binary wheels for the existing Python requirements. An on-image import checks the native libraries. The venv installer and build tools stay in the dependency stage. A Debian slim variant would retain much of the same package family. Alpine would require a separate musl wheel compatibility assessment. [Ubuntu Python 3.12 package](https://packages.ubuntu.com/noble/python3.12) · [Official Python image variants](https://hub.docker.com/_/python)

**Dashboard.** All 80 rows across 19 OS packages had a fixed version. The three CRITICAL rows affected brotli-libs, libcrypto3 and libssl3. The stable slim runtime reduces optional modules and their libraries. APK applies available updates for its release. The Node build stage supplies only the compiled assets. The image build runs `nginx -t` after installing the project configuration. [Official Nginx stable slim tags](https://hub.docker.com/_/nginx) · [Nginx stable security fixes](https://nginx.org/en/CHANGES-1.30)

**Exposure and disposition.** All rows below belong to the shipped OS layers. Python loads native libraries and Nginx serves HTTP and proxies API requests. The logs establish package presence. They do not establish that a particular vulnerable function runs for a request. No row has been accepted as an exception. Rebuild both candidates, inventory installed packages and rescan them against the current advisory database. For any remaining row, record its package and source package, installed and fixed versions, vendor advisory, and whether the service loads the library or invokes the utility. Apply a vendor fix or remove an unnecessary dependency and repeat the smoke test and scan. Where the vendor has no fix, evaluate a supported smaller runtime or track the advisory with the gate still failing.

<details>
<summary>ML baseline package findings (53)</summary>

| Installed OS package | Advisory | Severity | Vendor status | Installed | Fixed version in scan |
|---|---|---|---|---|---|
| bsdutils | CVE-2026-76642 | HIGH | affected | 1:2.41.5-0+deb13u1 | — |
| bsdutils | CVE-2026-78408 | HIGH | affected | 1:2.41.5-0+deb13u1 | — |
| bsdutils | CVE-2026-78409 | HIGH | affected | 1:2.41.5-0+deb13u1 | — |
| bsdutils | CVE-2026-78410 | HIGH | affected | 1:2.41.5-0+deb13u1 | — |
| dpkg | CVE-2026-91094 | HIGH | affected | 1.22.22 | — |
| libacl1 | CVE-2026-54369 | HIGH | affected | 2.3.2-2+b1 | — |
| libblkid1 | CVE-2026-76642 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| libblkid1 | CVE-2026-78408 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| libblkid1 | CVE-2026-78409 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| libblkid1 | CVE-2026-78410 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| libc-bin | CVE-2026-146838 | HIGH | affected | 2.41-12+deb13u6 | — |
| libc6 | CVE-2026-146838 | HIGH | affected | 2.41-12+deb13u6 | — |
| liblastlog2-2 | CVE-2026-76642 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| liblastlog2-2 | CVE-2026-78408 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| liblastlog2-2 | CVE-2026-78409 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| liblastlog2-2 | CVE-2026-78410 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| libmount1 | CVE-2026-76642 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| libmount1 | CVE-2026-78408 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| libmount1 | CVE-2026-78409 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| libmount1 | CVE-2026-78410 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| libncursesw6 | CVE-2025-69720 | HIGH | affected | 6.5+20250216-2 | — |
| libsmartcols1 | CVE-2026-76642 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| libsmartcols1 | CVE-2026-78408 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| libsmartcols1 | CVE-2026-78409 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| libsmartcols1 | CVE-2026-78410 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| libsqlite3-0 | CVE-2026-119373 | HIGH | affected | 3.46.1-7+deb13u2 | — |
| libsqlite3-0 | CVE-2026-119374 | HIGH | affected | 3.46.1-7+deb13u2 | — |
| libsqlite3-0 | CVE-2026-119379 | HIGH | affected | 3.46.1-7+deb13u2 | — |
| libsqlite3-0 | CVE-2026-119586 | HIGH | affected | 3.46.1-7+deb13u2 | — |
| libsqlite3-0 | CVE-2026-154739 | HIGH | affected | 3.46.1-7+deb13u2 | — |
| libsqlite3-0 | CVE-2026-154740 | HIGH | affected | 3.46.1-7+deb13u2 | — |
| libsystemd0 | CVE-2026-16742 | HIGH | affected | 257.13-1~deb13u1 | — |
| libtinfo6 | CVE-2025-69720 | HIGH | affected | 6.5+20250216-2 | — |
| libudev1 | CVE-2026-16742 | HIGH | affected | 257.13-1~deb13u1 | — |
| libuuid1 | CVE-2026-76642 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| libuuid1 | CVE-2026-78408 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| libuuid1 | CVE-2026-78409 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| libuuid1 | CVE-2026-78410 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| login | CVE-2026-76642 | HIGH | affected | 1:4.16.0-2+really2.41.5-0+deb13u1 | — |
| login | CVE-2026-78408 | HIGH | affected | 1:4.16.0-2+really2.41.5-0+deb13u1 | — |
| login | CVE-2026-78409 | HIGH | affected | 1:4.16.0-2+really2.41.5-0+deb13u1 | — |
| login | CVE-2026-78410 | HIGH | affected | 1:4.16.0-2+really2.41.5-0+deb13u1 | — |
| mount | CVE-2026-76642 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| mount | CVE-2026-78408 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| mount | CVE-2026-78409 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| mount | CVE-2026-78410 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| ncurses-base | CVE-2025-69720 | HIGH | affected | 6.5+20250216-2 | — |
| ncurses-bin | CVE-2025-69720 | HIGH | affected | 6.5+20250216-2 | — |
| perl-base | CVE-2026-9538 | HIGH | fix deferred | 5.40.1-6+deb13u1 | — |
| util-linux | CVE-2026-76642 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| util-linux | CVE-2026-78408 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| util-linux | CVE-2026-78409 | HIGH | affected | 2.41.5-0+deb13u1 | — |
| util-linux | CVE-2026-78410 | HIGH | affected | 2.41.5-0+deb13u1 | — |

</details>

<details>
<summary>Dashboard baseline package findings (80)</summary>

| Installed OS package | Advisory | Severity | Vendor status | Installed | Fixed version in scan |
|---|---|---|---|---|---|
| brotli-libs | CVE-2026-111497 | CRITICAL | fixed | 1.1.0-r2 | 1.1.1-r0 |
| busybox | CVE-2026-140044 | HIGH | fixed | 1.37.0-r12 | 1.37.0-r15 |
| busybox-binsh | CVE-2026-140044 | HIGH | fixed | 1.37.0-r12 | 1.37.0-r15 |
| c-ares | CVE-2026-33630 | HIGH | fixed | 1.34.5-r0 | 1.34.8-r0 |
| curl | CVE-2026-5773 | HIGH | fixed | 8.12.1-r1 | 8.14.1-r3 |
| curl | CVE-2026-6276 | HIGH | fixed | 8.12.1-r1 | 8.14.1-r3 |
| curl | CVE-2026-8286 | HIGH | fixed | 8.12.1-r1 | 8.14.1-r3 |
| curl | CVE-2026-8927 | HIGH | fixed | 8.12.1-r1 | 8.14.1-r3 |
| curl | CVE-2026-92392 | HIGH | fixed | 8.12.1-r1 | 8.14.1-r3 |
| libcrypto3 | CVE-2026-31789 | CRITICAL | fixed | 3.3.3-r0 | 3.3.7-r0 |
| libcrypto3 | CVE-2025-15467 | HIGH | fixed | 3.3.3-r0 | 3.3.6-r0 |
| libcrypto3 | CVE-2025-69421 | HIGH | fixed | 3.3.3-r0 | 3.3.6-r0 |
| libcrypto3 | CVE-2026-28387 | HIGH | fixed | 3.3.3-r0 | 3.3.7-r0 |
| libcrypto3 | CVE-2026-28388 | HIGH | fixed | 3.3.3-r0 | 3.3.7-r0 |
| libcrypto3 | CVE-2026-28389 | HIGH | fixed | 3.3.3-r0 | 3.3.7-r0 |
| libcrypto3 | CVE-2026-28390 | HIGH | fixed | 3.3.3-r0 | 3.3.7-r0 |
| libcrypto3 | CVE-2026-45447 | HIGH | fixed | 3.3.3-r0 | 3.3.7-r1 |
| libcrypto3 | CVE-2026-84782 | HIGH | fixed | 3.3.3-r0 | 3.3.7-r2 |
| libcurl | CVE-2026-5773 | HIGH | fixed | 8.12.1-r1 | 8.14.1-r3 |
| libcurl | CVE-2026-6276 | HIGH | fixed | 8.12.1-r1 | 8.14.1-r3 |
| libcurl | CVE-2026-8286 | HIGH | fixed | 8.12.1-r1 | 8.14.1-r3 |
| libcurl | CVE-2026-8927 | HIGH | fixed | 8.12.1-r1 | 8.14.1-r3 |
| libcurl | CVE-2026-92392 | HIGH | fixed | 8.12.1-r1 | 8.14.1-r3 |
| libexpat | CVE-2025-59375 | HIGH | fixed | 2.7.0-r0 | 2.7.2-r0 |
| libexpat | CVE-2026-113351 | HIGH | fixed | 2.7.0-r0 | 2.10.0-r0 |
| libexpat | CVE-2026-115506 | HIGH | fixed | 2.7.0-r0 | 2.10.0-r0 |
| libexpat | CVE-2026-117610 | HIGH | fixed | 2.7.0-r0 | 2.10.0-r0 |
| libexpat | CVE-2026-118370 | HIGH | fixed | 2.7.0-r0 | 2.10.0-r0 |
| libexpat | CVE-2026-25210 | HIGH | fixed | 2.7.0-r0 | 2.7.4-r0 |
| libexpat | CVE-2026-45186 | HIGH | fixed | 2.7.0-r0 | 2.8.1-r0 |
| libexpat | CVE-2026-66046 | HIGH | fixed | 2.7.0-r0 | 2.8.4-r0 |
| libexpat | CVE-2026-76641 | HIGH | fixed | 2.7.0-r0 | 2.8.4-r0 |
| libexpat | CVE-2026-76956 | HIGH | fixed | 2.7.0-r0 | 2.8.4-r0 |
| libexpat | CVE-2026-76957 | HIGH | fixed | 2.7.0-r0 | 2.8.4-r0 |
| libexpat | CVE-2026-77214 | HIGH | fixed | 2.7.0-r0 | 2.9.0-r0 |
| libexpat | CVE-2026-93990 | HIGH | fixed | 2.7.0-r0 | 2.8.5-r0 |
| libpng | CVE-2025-64720 | HIGH | fixed | 1.6.47-r0 | 1.6.53-r0 |
| libpng | CVE-2025-65018 | HIGH | fixed | 1.6.47-r0 | 1.6.53-r0 |
| libpng | CVE-2025-66293 | HIGH | fixed | 1.6.47-r0 | 1.6.53-r0 |
| libpng | CVE-2026-22695 | HIGH | fixed | 1.6.47-r0 | 1.6.54-r0 |
| libpng | CVE-2026-22801 | HIGH | fixed | 1.6.47-r0 | 1.6.54-r0 |
| libpng | CVE-2026-25646 | HIGH | fixed | 1.6.47-r0 | 1.6.55-r0 |
| libssl3 | CVE-2026-31789 | CRITICAL | fixed | 3.3.3-r0 | 3.3.7-r0 |
| libssl3 | CVE-2025-15467 | HIGH | fixed | 3.3.3-r0 | 3.3.6-r0 |
| libssl3 | CVE-2025-69421 | HIGH | fixed | 3.3.3-r0 | 3.3.6-r0 |
| libssl3 | CVE-2026-28387 | HIGH | fixed | 3.3.3-r0 | 3.3.7-r0 |
| libssl3 | CVE-2026-28388 | HIGH | fixed | 3.3.3-r0 | 3.3.7-r0 |
| libssl3 | CVE-2026-28389 | HIGH | fixed | 3.3.3-r0 | 3.3.7-r0 |
| libssl3 | CVE-2026-28390 | HIGH | fixed | 3.3.3-r0 | 3.3.7-r0 |
| libssl3 | CVE-2026-45447 | HIGH | fixed | 3.3.3-r0 | 3.3.7-r1 |
| libssl3 | CVE-2026-84782 | HIGH | fixed | 3.3.3-r0 | 3.3.7-r2 |
| libxml2 | CVE-2025-32414 | HIGH | fixed | 2.13.4-r5 | 2.13.4-r6 |
| libxml2 | CVE-2025-32415 | HIGH | fixed | 2.13.4-r5 | 2.13.4-r6 |
| libxml2 | CVE-2025-49794 | HIGH | fixed | 2.13.4-r5 | 2.13.9-r0 |
| libxml2 | CVE-2025-49795 | HIGH | fixed | 2.13.4-r5 | 2.13.9-r0 |
| libxml2 | CVE-2025-49796 | HIGH | fixed | 2.13.4-r5 | 2.13.9-r0 |
| libxml2 | CVE-2026-11979 | HIGH | fixed | 2.13.4-r5 | 2.13.9-r2 |
| libxml2 | CVE-2026-6732 | HIGH | fixed | 2.13.4-r5 | 2.13.9-r1 |
| libxml2 | CVE-2026-86138 | HIGH | fixed | 2.13.4-r5 | 2.13.9-r2 |
| libxml2 | CVE-2026-86139 | HIGH | fixed | 2.13.4-r5 | 2.13.9-r2 |
| libxml2 | CVE-2026-86140 | HIGH | fixed | 2.13.4-r5 | 2.13.9-r2 |
| libxml2 | CVE-2026-86142 | HIGH | fixed | 2.13.4-r5 | 2.13.9-r2 |
| libxml2 | CVE-2026-86143 | HIGH | fixed | 2.13.4-r5 | 2.13.9-r2 |
| libxml2 | CVE-2026-86144 | HIGH | fixed | 2.13.4-r5 | 2.13.9-r2 |
| libxslt | CVE-2026-125350 | HIGH | fixed | 1.1.42-r2 | 1.1.42-r3 |
| libxslt | CVE-2026-87636 | HIGH | fixed | 1.1.42-r2 | 1.1.42-r3 |
| libxslt | CVE-2026-9947 | HIGH | fixed | 1.1.42-r2 | 1.1.42-r3 |
| musl | CVE-2026-107891 | HIGH | fixed | 1.2.5-r9 | 1.2.5-r12 |
| musl | CVE-2026-40200 | HIGH | fixed | 1.2.5-r9 | 1.2.5-r11 |
| musl-utils | CVE-2026-107891 | HIGH | fixed | 1.2.5-r9 | 1.2.5-r12 |
| musl-utils | CVE-2026-40200 | HIGH | fixed | 1.2.5-r9 | 1.2.5-r11 |
| nghttp2-libs | CVE-2026-27135 | HIGH | fixed | 1.64.0-r0 | 1.68.1 |
| pcre2 | CVE-2026-103111 | HIGH | fixed | 10.43-r0 | 10.43-r1 |
| pcre2 | CVE-2026-86145 | HIGH | fixed | 10.43-r0 | 10.43-r1 |
| pcre2 | CVE-2026-89157 | HIGH | fixed | 10.43-r0 | 10.43-r1 |
| pcre2 | CVE-2026-89161 | HIGH | fixed | 10.43-r0 | 10.43-r1 |
| ssl_client | CVE-2026-140044 | HIGH | fixed | 1.37.0-r12 | 1.37.0-r15 |
| tiff | CVE-2026-4775 | HIGH | fixed | 4.7.0-r0 | 4.7.2-r0 |
| zlib | CVE-2026-22184 | HIGH | fixed | 1.3.1-r2 | 1.3.2-r0 |
| zlib | CVE-2026-85091 | HIGH | fixed | 1.3.1-r2 | 1.3.2-r1 |

</details>

## Phase 7.2 security remediation, 22 December 2026

**BLOCKED for public release.** The checked branch is phase7-integration at dd9fcd4. No integration commit, hosted workflow, deployment, recovery, experiment or model change occurred. No finding was suppressed.

## Evidence and decision

| Check | Windows baseline on 21 December | This worktree after edits |
|---|---|---|
| Regression | PASS 113/113 | FAIL exit 1. 74 passed, zero failed cases, Java compilation could not resolve the parent. The 40 Java cases are BLOCKED. |
| Maven | PASS verify | PASS original tree and effective POM via help plugin 3.5.2. BLOCKED updated tree, effective POM and verify. Maven Central DNS failed and 3.5.16 was absent offline. |
| Trivy filesystem | FAIL 34 HIGH and 12 CRITICAL on the POM | BLOCKED worktree, publication and legacy scans. WinGet executable access denied. No measured after count. |
| pip-audit | FAIL eight distinct advisories | BLOCKED audit 2.10.1 could not bootstrap pip. Installed-path retry failed with Windows socket error 10013. |
| Python dependencies | PASS pip check | PASS cached wheels, pip check and 30 tests. The test client emitted an httpx deprecation warning. |
| npm | PASS zero vulnerabilities | PASS isolated offline npm ci with lifecycle scripts disabled, 147 packages. BLOCKED registry audit, bulk endpoint inaccessible. |
| Gitleaks | FAIL six generic-api-key hits outside publication | BLOCKED executable access denied. PASS fallback publication checks. Zero confirmed secrets in reviewed files. |
| Actionlint and Helm | PASS | BLOCKED installed tool paths inaccessible. PASS SnakeYAML duplicate-key check, nine job timeouts, immutable action pins and bash syntax for 28 extracted steps and ci/compose.sh. |
| Compose, hosted jobs and image scanning | Separate from prior host tests | NOT EXECUTED. Docker CLI unavailable here. No live service access or remote changes. |

The integration worktree's 40 Java tests passed against the **old** POM during this review. One Chromium launch timed out in that preliminary run. Two later browser runs passed unchanged. The new test initially compared distinct request timestamps as equal. It now validates UTC on each and compares all other fields. See [test results](TEST_REPORT.md).

## Dependency choices

| Component | Before | Requested after |
|---|---|---|
| Java / Boot | 21 / 3.5.4 | 21 / 3.5.16 |
| Cloud / Gateway WebMVC | direct 4.3.0 | 2025.0.3 BOM / 4.3.5 |
| Spring Framework / Security | 6.2.9 / 6.5.2 | 6.2.19 / 6.5.11 via Boot |
| Spring Data Commons / Micrometer | 3.5.2 / 1.15.2 | 3.5.13 / 1.15.12 via Boot |
| Tomcat / Jackson BOM | 10.1.43 / 2.19.2 | 10.1.63 / 2.21.7 |
| PostgreSQL driver / BC provider | 42.7.7 / 1.80 | 42.7.12 / 1.85 |
| Springdoc / AssertJ test library | 2.8.9 / 3.27.3 | 2.8.9 / 3.27.7 |
| FastAPI / Starlette | 0.115.12 / 0.46.2 | 0.168.4 / 1.11.2 |
| pytest / httpx | 8.3.5 / 0.28.1 | 9.2.0 / 0.28.1 test only |
| New explicit support pins | undeclared | annotated-doc 0.0.7, opentelemetry-api 1.46.2, Pygments 2.21.0 (test) |

Java versions are targets pending resolution. [Boot 3.5.16](https://spring.io/blog/2026/06/25/spring-boot-3-5-16-available-now/) ended OSS support. [Cloud 2025.0.3](https://spring.io/blog/2026/06/11/spring-cloud-2025-0-3-aka-northfields-has-been-released/) aligns Gateway with that line. [Springdoc's compatibility matrix](https://springdoc.org/v2/faq.html) supports 2.8.x. No direct finding justified changing it.

[Boot management](https://docs.spring.io/spring-boot/3.5/appendix/dependency-versions/coordinates.html) would leave Tomcat at 10.1.55, Jackson at 2.21.4 and pgJDBC at 42.7.11. The findings below require newer patches. Use family properties for [Tomcat](https://tomcat.apache.org/security-10.html), [Jackson](https://github.com/FasterXML/jackson/wiki/Jackson-Release-2.21.7) and [pgJDBC](https://jdbc.postgresql.org/download/). Cloud starter pulled the only BC artifact. Its [1.85 release](https://www.bouncycastle.org/resources/new-release-bouncy-castle-java-1-85/) is managed directly. No Spring 7 jars were mixed into Boot 3.

FastAPI's old Starlette cap below 0.47 prevented remediation. The 0.168.4 wheel requires Starlette >=1.6.0. Python 3.12 installed both versions together. [Starlette 1.11.2](https://github.com/Kludex/starlette/releases/tag/1.11.2) and [pytest 9.2.0](https://pypi.org/project/pytest/9.2.0/) exceed the cached advisory fixes below. No new pip-audit clearance is implied. Runtime and tests share one pinned runtime manifest. Indirect dependencies are still resolver-selected. NumPy 2.2.5, pandas 2.2.3, scikit-learn 1.6.1 and joblib 1.5.0 are unchanged. No active model was loaded or written for the new test.

## Open Spring risks

- [CVE-2026-47884](https://spring.io/security/cve-2026-47884/) and [CVE-2026-47890](https://spring.io/security/cve-2026-47890/) still include spring-webmvc 6.2.19. GHSA database severity is CRITICAL for each. Spring rates these MEDIUM and LOW respectively. Fixes are 6.2.20 under enterprise support or 7.0.9 on a different framework line.
- [CVE-2026-59487](https://spring.io/security/cve-2026-59487/) is a separate MEDIUM vendor advisory covering Gateway 4.3.5. Fixes include enterprise 4.3.8 or OSS 5.0.6. Source search found no XsltView, SSE fragments or response body rewrite implementation. This limits evidence of exposure and does not clear any finding.
- No enterprise repository is configured. A supported OSS migration needs separate validation of Boot 4, the matching Cloud train, Spring Security 7, MVC routing, servlet APIs, Jackson serialization, Springdoc, persistence, tracing and recovery guards. Do not deploy this intermediate dependency set on the basis of version comparisons.

## Advisory inventory

The 21 December cached Trivy database was read locally, matching GitHub advisory version ranges against the original resolved tree and Python versions. The 34 HIGH and 12 CRITICAL runtime matches agree in aggregate with the supplied result. AssertJ adds one test-only HIGH. No original per-ID host export was supplied. These are independently reconstructed matches, **not** a Trivy or pip-audit run. Each Java entry awaits Maven resolution and rescanning. Python entries await registry access for pip-audit. Fixes are database releases across branches, not instructions to downgrade or change major versions.

| Dependency | Original | Advisory | Severity | Fix versions |
|---|---|---|---|---|
| jackson-core | 2.19.2 | CVE-2026-68494 | HIGH | 2.18.8, 2.21.4 |
| jackson-core | 2.19.2 | CVE-2026-89407 | HIGH | 2.18.11, 2.21.7, 2.22.3 |
| jackson-core | 2.19.2 | CVE-2026-89425 | HIGH | 2.21.7, 2.22.3, 2.18.11 |
| jackson-databind | 2.19.2 | CVE-2026-54512 | HIGH | 2.18.8, 3.1.4, 2.21.4 |
| jackson-databind | 2.19.2 | CVE-2026-54513 | HIGH | 2.18.8, 2.21.4, 3.1.4 |
| jackson-databind | 2.19.2 | CVE-2026-68497 | HIGH | 2.18.10, 2.21.6, 2.22.2 |
| jackson-databind | 2.19.2 | CVE-2026-91776 | HIGH | 2.18.11, 2.21.7, 2.22.3 |
| jackson-databind | 2.19.2 | CVE-2026-91777 | HIGH | 2.21.7, 2.18.11, 2.22.3 |
| micrometer-core | 1.15.2 | CVE-2026-40983 | HIGH | 1.16.6, 1.15.12 |
| micrometer-core | 1.15.2 | CVE-2026-40984 | HIGH | 1.16.6, 1.15.12 |
| tomcat-embed-core | 10.1.43 | CVE-2025-48989 | HIGH | 11.0.10, 10.1.44, 9.0.108 |
| tomcat-embed-core | 10.1.43 | CVE-2025-55752 | HIGH | 11.0.11, 10.1.45, 9.0.109 |
| tomcat-embed-core | 10.1.43 | CVE-2026-24734 | HIGH | 11.0.18, 10.1.52, 9.0.115 |
| tomcat-embed-core | 10.1.43 | CVE-2026-24880 | HIGH | 9.0.116, 10.1.52, 11.0.20 |
| tomcat-embed-core | 10.1.43 | CVE-2026-34483 | HIGH | 9.0.116, 10.1.54, 11.0.21 |
| tomcat-embed-core | 10.1.43 | CVE-2026-34487 | HIGH | 9.0.117, 10.1.54, 11.0.21 |
| tomcat-embed-core | 10.1.43 | CVE-2026-41284 | HIGH | 9.0.118, 10.1.55, 11.0.22 |
| tomcat-embed-core | 10.1.43 | CVE-2026-41293 | CRITICAL | 9.0.118, 10.1.55, 11.0.22 |
| tomcat-embed-core | 10.1.43 | CVE-2026-42498 | HIGH | 9.0.118, 10.1.55, 11.0.22 |
| tomcat-embed-core | 10.1.43 | CVE-2026-43512 | CRITICAL | 9.0.118, 10.1.55, 11.0.22 |
| tomcat-embed-core | 10.1.43 | CVE-2026-43513 | HIGH | 9.0.118, 10.1.55, 11.0.22 |
| tomcat-embed-core | 10.1.43 | CVE-2026-43515 | CRITICAL | 9.0.118, 10.1.55, 11.0.22 |
| tomcat-embed-core | 10.1.43 | CVE-2026-53404 | HIGH | 11.0.23, 10.1.56, 9.0.119 |
| tomcat-embed-core | 10.1.43 | CVE-2026-55276 | CRITICAL | 11.0.23, 10.1.56, 9.0.119 |
| tomcat-embed-core | 10.1.43 | CVE-2026-65182 | CRITICAL | 11.0.25, 10.1.58, 9.0.121 |
| tomcat-embed-core | 10.1.43 | CVE-2026-65905 | CRITICAL | 11.0.25, 10.1.58, 9.0.121 |
| tomcat-embed-core | 10.1.43 | CVE-2026-68525 | CRITICAL | 11.0.25, 10.1.58, 9.0.121 |
| assertj-core | 3.27.3 | CVE-2026-24400 | HIGH | 3.27.7 |
| bcprov-jdk18on | 1.80 | CVE-2025-14813 | CRITICAL | 1.80.2, 1.81.1, 1.84 |
| bcprov-jdk18on | 1.80 | CVE-2026-13506 | HIGH | 1.85 |
| bcprov-jdk18on | 1.80 | CVE-2026-5598 | HIGH | 1.84, 1.84, 1.80.2 |
| bcprov-jdk18on | 1.80 | CVE-2026-8763 | CRITICAL | 1.85 |
| postgresql | 42.7.7 | CVE-2026-42198 | HIGH | 42.7.11 |
| postgresql | 42.7.7 | CVE-2026-54291 | HIGH | 42.7.12 |
| spring-boot | 3.5.4 | CVE-2026-40973 | HIGH | 4.0.6, 3.5.14 |
| spring-boot-starter-actuator | 3.5.4 | CVE-2026-22731 | HIGH | 3.5.12, 4.0.4 |
| spring-boot-starter-actuator | 3.5.4 | CVE-2026-22733 | HIGH | 4.0.4, 3.5.12 |
| spring-data-commons | 3.5.2 | CVE-2026-41695 | HIGH | 4.0.6, 3.5.12 |
| spring-data-commons | 3.5.2 | CVE-2026-41716 | HIGH | 4.0.6, 3.5.12 |
| spring-security-core | 6.5.2 | CVE-2025-41248 | HIGH | 6.4.10, 6.5.4 |
| spring-security-web | 6.5.2 | CVE-2026-22732 | CRITICAL | 6.5.9, 7.0.4 |
| spring-core | 6.2.9 | CVE-2025-41249 | HIGH | 6.2.11 |
| spring-expression | 6.2.9 | CVE-2026-41850 | HIGH | 7.0.8, 6.2.19 |
| spring-webmvc | 6.2.9 | CVE-2026-41842 | HIGH | 7.0.8, 6.2.19 |
| spring-webmvc | 6.2.9 | CVE-2026-41845 | HIGH | 7.0.8, 6.2.19 |
| spring-webmvc | 6.2.9 | CVE-2026-47884 | CRITICAL | 7.0.9 |
| spring-webmvc | 6.2.9 | CVE-2026-47890 | CRITICAL | 7.0.9 |
| pytest | 8.3.5 | CVE-2025-71176 | MEDIUM | 9.0.3 |
| starlette | 0.46.2 | CVE-2025-54121 | MEDIUM | 0.47.2 |
| starlette | 0.46.2 | CVE-2025-62727 | HIGH | 0.49.1 |
| starlette | 0.46.2 | CVE-2026-48710 | MEDIUM | 1.0.1 |
| starlette | 0.46.2 | CVE-2026-48817 | MEDIUM | 1.1.0 |
| starlette | 0.46.2 | CVE-2026-48818 | HIGH | 1.1.0 |
| starlette | 0.46.2 | CVE-2026-54282 | LOW | 1.3.0 |
| starlette | 0.46.2 | CVE-2026-54283 | HIGH | 1.3.1 |

## Publication boundary

The six host matches were all in the ignored NumPy MT19937 JUMP_TEST_DATA fixtures at lines 23, 24, 29, 30, 35 and 36. They are deterministic random-generator test vectors. The original generated pytest directory permission warning limits the broad directory scan. Neither directory is published. No third-party files or Gitleaks rules were edited.

The snapshot combines 11 index blobs with 207 eligible additions, including the legacy dashboard and its dependency-free lockfile. Git hash-object checks line-ending conversions without writing objects. The 218 files include the workflow, lockfiles, manifests, documentation, verification scripts and both evidence copies. Five SHA-256 checks per copy passed. The largest file was 280689 bytes. The template's credential fields are empty. Local environment files, secrets, IDE state, databases, backup files, build output, sessions, virtual environments, models and raw reports must remain excluded. Recheck any later edits and the final index.

Review the [binary and identity limitations](SECURITY_AUDIT_REPORT.md) before publication. The earlier OCR and PDF checks and current fallback rules do not prove the absence of secrets in media or history. No separate legacy vulnerability result is available. The scanner script stores redacted Gitleaks JSON and separate worktree, snapshot and legacy Trivy reports under ignored .verify. Findings remain private. Review scanner diagnostics for partial coverage. A directory scan can miss unresolved Maven dependencies and indirect Python packages. pip-audit resolves Python requirements, npm audit evaluates the Node lock graph and the packaged JAR and Linux images need their own scans.

## Host verification

Run from the integration root in Windows PowerShell. Check each exit code before treating a gate as passed. The Maven online run must populate the cache before offline regression. Run the security script even if another independent gate fails.

~~~powershell
git rev-parse --show-toplevel
git branch --show-current
git rev-parse --short HEAD
git diff --cached --name-status
git diff --cached --check
$dir = (New-Item -ItemType Directory -Force .verify\phase72-host).FullName
$py = '.\.venv\Scripts\python.exe'
& $py -m pip install -r ml-service/requirements.txt
& $py -m pip check
& "$env:TEMP\signal-security-tools\Scripts\python.exe" -m pip_audit -r ml-service/requirements.txt
mvn.cmd -B -ntp -f platform-backend/pom.xml verify
mvn.cmd -B -ntp -f platform-backend/pom.xml org.apache.maven.plugins:maven-help-plugin:3.5.2:effective-pom "-Doutput=$dir\effective.xml"
mvn.cmd -B -ntp -f platform-backend/pom.xml dependency:tree "-DoutputFile=$dir\tree.txt"
Push-Location dashboard
try {
  npm.cmd ci --no-audit
  npx.cmd --no-install playwright install chromium
  npm.cmd audit
} finally { Pop-Location }
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\tests\verify-contracts.ps1
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\tests\trace-verification.ps1
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\run-regression.ps1
actionlint .github/workflows/check.yml
helm lint infrastructure/helm --namespace observer-demo
helm template lab infrastructure/helm --namespace observer-demo | Out-Null
& $py ci/publication.py
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\scan-publication.ps1
~~~

The [pre-push checklist](PRE_PUSH_CHECKLIST.md) includes isolated Compose configuration validation. The workflow uses Java 21, Python 3.12, Node 24, Chromium with Linux dependencies, masked temporary CI credentials, disabled simulations and recovery, emergency stop, runner-only cleanup, read-only repository permissions and sanitized short-lived artifacts. Cache keys cover both Python manifests. The Python floor is 30. Hosted execution is pending. Backend and ML images need a future authorized rebuild and image scans after the blockers are resolved.
