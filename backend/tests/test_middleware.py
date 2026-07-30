from types import SimpleNamespace

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import middleware


def test_published_inference_has_an_independent_rate_limit_bucket(monkeypatch) -> None:
    settings = SimpleNamespace(
        rate_limit_enabled=True,
        rate_limit_auth_per_minute=1,
        rate_limit_api_per_minute=1,
        rate_limit_inference_per_minute=2,
        rate_limit_strict_per_minute=1,
    )
    monkeypatch.setattr(middleware, "get_settings", lambda: settings)
    monkeypatch.setattr(middleware, "_auth_limiter", None)
    monkeypatch.setattr(middleware, "_strict_limiter", None)
    monkeypatch.setattr(middleware, "_api_limiter", None)
    monkeypatch.setattr(middleware, "_inference_limiter", None)

    app = FastAPI()
    app.add_middleware(middleware.RateLimitMiddleware)

    @app.post("/api/deploy/inference/service-a")
    def inference() -> dict:
        return {"ok": True}

    @app.get("/api/control")
    def control() -> dict:
        return {"ok": True}

    with TestClient(app) as client:
        headers = {"X-API-Key": "wave_sk_test"}
        assert (
            client.post("/api/deploy/inference/service-a", headers=headers).status_code
            == 200
        )
        assert (
            client.post("/api/deploy/inference/service-a", headers=headers).status_code
            == 200
        )
        assert (
            client.post("/api/deploy/inference/service-a", headers=headers).status_code
            == 429
        )
        assert client.get("/api/control").status_code == 200
        assert client.get("/api/control").status_code == 429


def test_local_only_policy_blocks_remote_surfaces(monkeypatch) -> None:
    monkeypatch.setattr(
        middleware,
        "get_settings",
        lambda: SimpleNamespace(wave_local_only=True),
    )

    app = FastAPI()
    app.add_middleware(middleware.LocalOnlyPolicyMiddleware)

    @app.get("/api/compute/skus")
    def compute_skus() -> dict:
        return {"ok": True}

    @app.get("/api/auth/github/authorize")
    def github_authorize() -> dict:
        return {"ok": True}

    @app.post("/api/auth/login")
    def local_login() -> dict:
        return {"ok": True}

    with TestClient(app) as client:
        compute = client.get("/api/compute/skus")
        assert compute.status_code == 403
        assert compute.json()["error"] == "local_only_policy"
        assert client.get("/api/auth/github/authorize").status_code == 403
        assert client.post("/api/auth/login").status_code == 200
