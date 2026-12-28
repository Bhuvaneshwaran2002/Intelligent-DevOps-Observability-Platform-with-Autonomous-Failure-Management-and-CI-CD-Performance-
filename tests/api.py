"""Live Compose smoke test. Creates a test customer, product and two orders."""
import json, os, secrets
from urllib.request import Request, urlopen
from urllib.error import HTTPError

def call(path, token=None, body=None, expected=200):
    port = "8081" if path.startswith("ops/") else "8080"
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = Request("http://localhost:" + port + "/" + path, None if body is None else json.dumps(body).encode(), headers)
    try:
        with urlopen(req, timeout=15) as response:
            assert response.status == expected
            return json.load(response)
    except HTTPError as error:
        if error.code != expected:
            raise

call("ops/overview", expected=401)
call("ops/overview", "invalid.token.signature", expected=401)
call("users/login", body={"name":"admin", "password":secrets.token_hex(20)}, expected=401)
admin = call("users/login", body={"name": "admin", "password": os.environ["ADMIN_PASSWORD"]})["token"]
user = {"name": "buyer" + secrets.token_hex(6), "password": secrets.token_hex(16)}
call("users/register", body=user)
buyer = call("users/login", body=user)["token"]
call("ops/stop", buyer, {}, 403)
product = {"name": "Fixture", "price": 1000, "stock": 2}
call("products", buyer, product, 403)
pid = call("products", admin, product)["id"]
assert call(f"orders?product={pid}", buyer, {})["status"] == "PAID"
assert call(f"orders?product={pid}&decline=true", buyer, {})["status"] == "FAILED"
assert call(f"products/{pid}", buyer)["stock"] == 1
assert len(call("payments", buyer)) == len(call("orders", buyer)) == 2
assert "active" in call("ops/overview", buyer)
uid = call("users/me", buyer)["id"]
call("ops/users", buyer, expected=403)
call("ops/policy", buyer, {}, 403)
def post_empty(path, token):
    req = Request("http://localhost:8081/ops/" + path, b"{}", {"Authorization": "Bearer " + token, "Content-Type": "application/json"})
    with urlopen(req, timeout=15) as result:
        assert result.status in (200, 204)

post_empty(f"role?id={uid}&role=DevOps%20Engineer", admin)
try:
    engineer = call("users/login", body=user)["token"]
    call("ops/policy", engineer, {}, 403)
    call("ops/simulate?service=postgres&kind=CPU&duration=60", engineer, {}, 400)
    assert "active" in call("ops/overview", engineer)
finally:
    post_empty(f"role?id={uid}&role=Viewer", admin)
print("Commerce, authorization and overview checks passed")
