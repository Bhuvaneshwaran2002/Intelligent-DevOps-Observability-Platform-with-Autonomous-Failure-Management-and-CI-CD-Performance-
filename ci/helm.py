"""Check the offline render. No Kubernetes client or cluster credentials."""
import sys
import yaml

docs = [doc for doc in yaml.safe_load_all(sys.stdin) if doc]
objects = {(doc["kind"], doc["metadata"]["name"]): doc for doc in docs}
assert len(objects) == len(docs)
values = yaml.safe_load(open("infrastructure/helm/values.yaml", encoding="utf8"))
assert not values["clusterFaults"]
assert len(values["apps"]) == 14
for kind, name in objects:
    assert kind not in ("ClusterRole", "ClusterRoleBinding", "Secret", "Namespace")
    assert objects[kind, name]["metadata"].get("namespace", "observer-demo") == "observer-demo"
for name, app in values["apps"].items():
    svc = objects["Service", name]["spec"]
    deployment = objects["Deployment", name]["spec"]
    pod = deployment["template"]
    assert svc["selector"] == deployment["selector"]["matchLabels"] == pod["metadata"]["labels"]
    assert svc["ports"][0]["port"] == app["port"]
    container = pod["spec"]["containers"][0]
    assert app["image"] == container["image"]
    if name == "platform":
        assert pod["spec"]["serviceAccountName"] == "observer"
    else:
        assert pod["spec"]["automountServiceAccountToken"] is False
    env = {e["name"]: e for e in container.get("env", [])}
    keys = {"DB_PASSWORD", "JWT_SECRET"} if app.get("java") else set()
    if name == "user-service":
        keys.add("ADMIN_PASSWORD")
    if name == "platform":
        keys.update(("GITHUB_REPO", "GITHUB_TOKEN", "RECOVERY_ENABLED"))
    expected = {key: key for key in keys}
    if name == "postgres":
        expected["POSTGRES_PASSWORD"] = "DB_PASSWORD"
    if name == "grafana":
        expected["GF_SECURITY_ADMIN_PASSWORD"] = "ADMIN_PASSWORD"
    for var, key in expected.items():
        assert env[var]["valueFrom"]["secretKeyRef"] == {"name": "lab", "key": key}
assert ("ServiceAccount","observer") in objects
binding = objects["RoleBinding","observer"]
assert binding["subjects"] == [{"kind":"ServiceAccount","name":"observer","namespace":"observer-demo"}]
assert binding["roleRef"]["kind"] == "Role" and binding["roleRef"]["name"] == "observer"
assert objects["Role","observer"]["rules"] == [
    {"apiGroups":[""],"resources":["pods","events"],"verbs":["get","list"]},
    {"apiGroups":["apps"],"resources":["deployments"],"verbs":["list"]},
    {"apiGroups":["apps"],"resources":["deployments","deployments/scale"],
     "resourceNames":["product-service","payment-service","order-service"],"verbs":["get","patch"]}]
print("Validated 14 service/deployment pairs and observer access")
