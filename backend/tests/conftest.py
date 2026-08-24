from __future__ import annotations

import os
import tempfile
from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

_test_root = Path(tempfile.mkdtemp(prefix="wave-test-"))
# Test defaults must be independent from repository-local runtime .env files.
# Explicitly keep the shared suite in cloud mode; Client Edition behaviour is
# covered by tests that opt into wave_edition=client directly.
os.environ["WAVE_EDITION"] = "cloud"
os.environ["WAVE_LOCAL_ONLY"] = "false"
os.environ["JWT_SECRET"] = "test-secret"
os.environ["RATE_LIMIT_ENABLED"] = "false"
os.environ["HUAWEI_IAM_DEMO"] = "true"
os.environ["OBS_ENABLED"] = "false"
os.environ["DATABASE_URL"] = f"sqlite:///{(_test_root / 'test.db').as_posix()}"
os.environ["DATA_DIR"] = str(_test_root / "files")
os.environ["JOB_AGENT_SECRET"] = "test-agent-secret"
os.environ["COPILOT_ENABLED"] = "true"
os.environ["WAVE_COMPUTE_PROVIDER_MODE"] = "simulation"
os.environ["COMPUTE_MOCK_GRANT_ENABLED"] = "true"
os.environ["HUAWEI_BILLING_ENABLED"] = "false"
os.environ["MODELARTS_PROJECT_TRAINING_ENABLED"] = "false"
os.environ["ALIYUN_PROJECT_TRAINING_ENABLED"] = "false"
os.environ["AUTODL_ENABLE_REAL_CREATE"] = "false"
os.environ["AUTODL_SMOKE_TRAINING"] = "false"
os.environ["AUTODL_PROJECT_TRAINING_ENABLED"] = "false"
os.environ["AUTODL_TOKEN"] = ""
os.environ["AUTODL_IMAGE_UUID"] = ""
os.environ["AUTODL_GPU_SPEC_UUID_RTX_4090"] = ""
os.environ["HW_AK"] = ""
os.environ["HW_SK"] = ""
os.environ["HW_REGION"] = "cn-east-3"
os.environ["MODELARTS_PROJECT_ID"] = ""
os.environ["MODELARTS_ENDPOINT"] = ""
os.environ["MODELARTS_ENGINE_ID"] = ""
os.environ["MODELARTS_FLAVOR_ID"] = ""
os.environ["MODELARTS_FLAVOR_MAP"] = ""
os.environ["HUAWEI_OBS_DATA_BUCKET"] = ""
os.environ["HUAWEI_OBS_ARTIFACT_BUCKET"] = ""
os.environ["HUAWEI_OBS_CODE_URI"] = ""
os.environ["SWR_ENDPOINT"] = ""
os.environ["SWR_NAMESPACE"] = ""
os.environ["HUAWEI_SWR_IMAGE"] = ""
os.environ["FUNCTIONGRAPH_ENDPOINT"] = ""
os.environ["FUNCTIONGRAPH_URN"] = ""
os.environ["HUAWEI_PROJECT_ID"] = ""
os.environ["VELA_ENABLED"] = "true"
os.environ["VELA_LLM_PROVIDER"] = "deepseek"
os.environ["VELA_DEEPSEEK_API_KEY"] = ""
os.environ["VELA_DEEPSEEK_BASE_URL"] = "https://api.deepseek.com"
os.environ["VELA_DEEPSEEK_MODEL"] = "deepseek-v4-flash"
os.environ["VELA_PANGU_ENDPOINT"] = ""
os.environ["VELA_PANGU_API_KEY"] = ""
os.environ["VELA_PANGU_MODEL"] = ""
os.environ["VELA_OPENAI_COMPATIBLE_BASE_URL"] = ""
os.environ["VELA_OPENAI_COMPATIBLE_API_KEY"] = ""
os.environ["VELA_OPENAI_COMPATIBLE_MODEL"] = ""
os.environ["VELA_LLM_BASE_URL"] = ""
os.environ["VELA_LLM_API_KEY"] = ""
os.environ["VELA_LLM_MODEL"] = ""
os.environ["VELA_PUBLIC_BASE_URL"] = "http://testserver"
os.environ["AGENT_LLM_API_KEY"] = ""
os.environ["OPENAI_API_KEY"] = ""
os.environ["OPENAI_BASE_URL"] = ""

from app.config import get_settings  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402

get_settings.cache_clear()


@pytest.fixture(autouse=True)
def _reset_settings_cache() -> Generator[None, None, None]:
    """Keep environment-based settings isolated between tests."""
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


@pytest.fixture(autouse=True)
def _copilot_inmemory_ckpt(
    monkeypatch: pytest.MonkeyPatch,
) -> Generator[None, None, None]:
    try:
        from langgraph.checkpoint.memory import MemorySaver
    except ImportError:
        yield
        return

    from app.copilot import graph as copilot_graph
    from app.copilot.checkpointer import get_checkpointer

    saver = MemorySaver()
    get_checkpointer.cache_clear()
    monkeypatch.setattr("app.copilot.checkpointer.get_checkpointer", lambda: saver)
    copilot_graph._compiled_graph = None
    yield
    copilot_graph._compiled_graph = None
    get_checkpointer.cache_clear()


@pytest.fixture(scope="module", autouse=True)
def _module_db() -> Generator[None, None, None]:
    """Create tables once per module — fast. Data cleanup is per-test."""
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture(autouse=True)
def _cleanup_db() -> Generator[None, None, None]:
    """DELETE all rows between tests — gives clean data without DDL overhead."""
    yield
    import sqlalchemy.exc

    for table in reversed(Base.metadata.sorted_tables):
        try:
            with engine.begin() as conn:
                conn.execute(table.delete())
        except sqlalchemy.exc.OperationalError:
            pass  # table missing after schema migration tests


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
