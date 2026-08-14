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
    monkeypatch.setattr(middleware, "_api_write_limiter", None)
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


def test_query_limit_does_not_block_project_creation(monkeypatch) -> None:
    settings = SimpleNamespace(
        rate_limit_enabled=True,
        rate_limit_auth_per_minute=1,
        rate_limit_api_per_minute=1,
        rate_limit_inference_per_minute=1,
        rate_limit_strict_per_minute=1,
    )
    monkeypatch.setattr(middleware, "get_settings", lambda: settings)
    monkeypatch.setattr(middleware, "_auth_limiter", None)
    monkeypatch.setattr(middleware, "_strict_limiter", None)
    monkeypatch.setattr(middleware, "_api_limiter", None)
    monkeypatch.setattr(middleware, "_api_write_limiter", None)
    monkeypatch.setattr(middleware, "_inference_limiter", None)

    app = FastAPI()
    app.add_middleware(middleware.RateLimitMiddleware)

    @app.get("/api/workspaces/")
    def workspaces() -> dict:
        return {"ok": True}

    @app.post("/api/workspaces/demo/projects")
    def create_project() -> dict:
        return {"ok": True}

    with TestClient(app) as client:
        assert client.get("/api/workspaces/").status_code == 200
        assert client.get("/api/workspaces/").status_code == 429
        assert client.post("/api/workspaces/demo/projects").status_code == 200


def test_unrelated_query_paths_have_independent_allowances(monkeypatch) -> None:
    settings = SimpleNamespace(
        rate_limit_enabled=True,
        rate_limit_auth_per_minute=1,
        rate_limit_api_per_minute=1,
        rate_limit_inference_per_minute=1,
        rate_limit_strict_per_minute=1,
    )
    monkeypatch.setattr(middleware, "get_settings", lambda: settings)
    monkeypatch.setattr(middleware, "_auth_limiter", None)
    monkeypatch.setattr(middleware, "_strict_limiter", None)
    monkeypatch.setattr(middleware, "_api_limiter", None)
    monkeypatch.setattr(middleware, "_api_write_limiter", None)
    monkeypatch.setattr(middleware, "_inference_limiter", None)

    app = FastAPI()
    app.add_middleware(middleware.RateLimitMiddleware)

    @app.get("/api/projects")
    def projects() -> dict:
        return {"ok": True}

    @app.get("/api/workspaces")
    def workspaces() -> dict:
        return {"ok": True}

    with TestClient(app) as client:
        assert client.get("/api/projects").status_code == 200
        assert client.get("/api/projects").status_code == 429
        assert client.get("/api/workspaces").status_code == 200


def test_unrelated_write_paths_have_independent_allowances(monkeypatch) -> None:
    settings = SimpleNamespace(
        rate_limit_enabled=True,
        rate_limit_auth_per_minute=1,
        rate_limit_api_per_minute=1,
        rate_limit_inference_per_minute=1,
        rate_limit_strict_per_minute=1,
    )
    monkeypatch.setattr(middleware, "get_settings", lambda: settings)
    monkeypatch.setattr(middleware, "_auth_limiter", None)
    monkeypatch.setattr(middleware, "_strict_limiter", None)
    monkeypatch.setattr(middleware, "_api_limiter", None)
    monkeypatch.setattr(middleware, "_api_write_limiter", None)
    monkeypatch.setattr(middleware, "_inference_limiter", None)

    app = FastAPI()
    app.add_middleware(middleware.RateLimitMiddleware)

    @app.put("/api/preferences")
    def preferences() -> dict:
        return {"ok": True}

    @app.post("/api/workspaces/demo/projects")
    def create_project() -> dict:
        return {"ok": True}

    with TestClient(app) as client:
        assert client.put("/api/preferences").status_code == 200
        assert client.put("/api/preferences").status_code == 429
        assert client.post("/api/workspaces/demo/projects").status_code == 200


def test_dynamic_api_paths_share_a_global_fallback_limit(monkeypatch) -> None:
    settings = SimpleNamespace(
        rate_limit_enabled=True,
        rate_limit_auth_per_minute=1,
        rate_limit_api_per_minute=10,
        rate_limit_api_global_per_minute=2,
        rate_limit_inference_per_minute=1,
        rate_limit_strict_per_minute=1,
    )
    monkeypatch.setattr(middleware, "get_settings", lambda: settings)
    monkeypatch.setattr(middleware, "_auth_limiter", None)
    monkeypatch.setattr(middleware, "_strict_limiter", None)
    monkeypatch.setattr(middleware, "_api_limiter", None)
    monkeypatch.setattr(middleware, "_api_write_limiter", None)
    monkeypatch.setattr(middleware, "_api_global_limiter", None)
    monkeypatch.setattr(middleware, "_api_write_global_limiter", None)
    monkeypatch.setattr(middleware, "_inference_limiter", None)

    app = FastAPI()
    app.add_middleware(middleware.RateLimitMiddleware)

    @app.get("/api/jobs/{job_id}")
    def get_job(job_id: str) -> dict:
        return {"ok": True, "id": job_id}

    with TestClient(app) as client:
        assert client.get("/api/jobs/one").status_code == 200
        assert client.get("/api/jobs/two").status_code == 200
        assert client.get("/api/jobs/three").status_code == 429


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
