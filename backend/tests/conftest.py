from __future__ import annotations

import os
import tempfile
from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

_test_root = Path(tempfile.mkdtemp(prefix="wave-test-"))
os.environ["JWT_SECRET"] = "test-secret"
os.environ["HUAWEI_IAM_DEMO"] = "true"
os.environ["DATABASE_URL"] = f"sqlite:///{(_test_root / 'test.db').as_posix()}"
os.environ["DATA_DIR"] = str(_test_root / "files")
os.environ["JOB_AGENT_SECRET"] = "test-agent-secret"

from app.config import get_settings  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402

get_settings.cache_clear()


@pytest.fixture(autouse=True)
def _reset_db() -> Generator[None, None, None]:
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture
def db() -> Generator[Session, None, None]:
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client() -> Generator[TestClient, None, None]:
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def auth_headers(client: TestClient) -> dict[str, str]:
    client.post(
        "/api/auth/register",
        json={"username": "testuser", "password": "secret12", "display_name": "Test"},
    )
    res = client.post(
        "/api/auth/login",
        data={"username": "testuser", "password": "secret12"},
    )
    token = res.json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}
