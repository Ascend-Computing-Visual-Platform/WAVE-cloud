from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_ROOT = Path(__file__).resolve().parent.parent
_REPO_ROOT = _BACKEND_ROOT.parent


def _env_file_paths() -> tuple[str, ...]:
    """先加载 backend/.env，再加载仓库根 .env（后者覆盖前者，便于统一到根目录）。"""
    paths: list[str] = []
    legacy = _BACKEND_ROOT / ".env"
    repo = _REPO_ROOT / ".env"
    if legacy.is_file():
        paths.append(str(legacy))
    if repo.is_file():
        paths.append(str(repo))
    return tuple(paths)


def _default_sqlite_url() -> str:
    p = _BACKEND_ROOT / "data" / "app.db"
    return f"sqlite:///{p.as_posix()}"


def _default_data_dir() -> str:
    return str(_BACKEND_ROOT / "data" / "files")


_settings_kw: dict = {"env_file_encoding": "utf-8", "extra": "ignore"}
_env_files = _env_file_paths()
if _env_files:
    _settings_kw["env_file"] = _env_files


class Settings(BaseSettings):
    model_config = SettingsConfigDict(**_settings_kw)

    database_url: str = Field(default_factory=_default_sqlite_url)
    # GaussDB / RDS：CA 证书路径（可选）；MySQL 用 pymysql ssl.ca，PostgreSQL 用 sslrootcert
    database_ssl_ca: str | None = None
    # 云库常回收空闲连接；SQLite 忽略；设为 0 关闭
    database_pool_recycle_seconds: int = 280
    jwt_secret: str = "change-me-in-production-use-long-random"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24

    # Huawei OBS (optional — unset => local file storage under data/files)
    hw_ak: str | None = None
    hw_sk: str | None = None
    hw_region: str = "cn-east-3"
    obs_bucket: str | None = None
    obs_endpoint: str | None = None  # e.g. https://obs.cn-east-3.myhuaweicloud.com

    # Huawei IAM / OIDC (optional)
    oidc_issuer: str | None = None
    oidc_client_id: str | None = None
    oidc_client_secret: str | None = None
    oidc_redirect_uri: str | None = (
        None  # frontend callback, e.g. http://localhost:5173/auth/callback
    )
    # 发现文档不可用时，可手工覆盖端点（与控制台 Issuer 文档一致即可）
    oidc_authorization_endpoint: str | None = None
    oidc_token_endpoint: str | None = None
    oidc_userinfo_endpoint: str | None = None
    oidc_jwks_uri: str | None = None
    huawei_iam_demo: bool = False  # if true, /auth/huawei/demo issues a demo JWT

    # CodeArts Repo API (optional)
    codearts_base_url: str | None = (
        None  # e.g. https://devcloud.cn-north-4.huaweicloud.com
    )
    codearts_token: str | None = None

<<<<<<< Updated upstream
=======
    # Training Agent ingest (POST /api/jobs/{id}/metrics|logs); header X-Agent-Token
    job_agent_secret: str | None = None

    # WAVE Agent (LangGraph) — 本地客户端 Executor 认证
    executor_token_secret: str | None = None

    # LLM 配置（Agent 使用）
    llm_provider: str = "openai"  # openai | anthropic | ...
    llm_api_key: str | None = None
    llm_model: str = "gpt-4o"
    llm_base_url: str | None = None

    # Agent 系统提示词路径（可选；不配则用内置默认）
    agent_system_prompt_path: str | None = None

>>>>>>> Stashed changes
    data_dir: str = Field(default_factory=_default_data_dir)


@lru_cache
def get_settings() -> Settings:
    return Settings()
