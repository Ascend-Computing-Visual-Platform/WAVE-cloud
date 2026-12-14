from functools import lru_cache
from pathlib import Path
from urllib.parse import urlparse

from pydantic import Field, field_validator, model_validator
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


def _default_log_dir() -> str:
    return str(_BACKEND_ROOT / "data" / "logs")


def _default_cors_origins() -> list[str]:
    return ["*"]


def _default_mcp_allowed_hosts() -> list[str]:
    return ["127.0.0.1:*", "localhost:*", "[::1]:*", "testserver"]


_settings_kw: dict = {"env_file_encoding": "utf-8", "extra": "ignore"}
_env_files = _env_file_paths()
if _env_files:
    _settings_kw["env_file"] = _env_files


class Settings(BaseSettings):
    model_config = SettingsConfigDict(**_settings_kw)

    # Cloud remains the default. WAVE-client sets edition=client and local_only=true.
    wave_edition: str = "cloud"
    wave_local_only: bool = False

    database_url: str = Field(default_factory=_default_sqlite_url)
    # GaussDB / RDS：CA 证书路径（可选）；MySQL 用 pymysql ssl.ca，PostgreSQL 用 sslrootcert
    database_ssl_ca: str | None = None
    # 云库常回收空闲连接；SQLite 忽略；设为 0 关闭
    database_pool_recycle_seconds: int = 280
    jwt_secret: str = Field(
        default="change-me-in-production-use-long-random",
        validation_alias="JWT_SECRET",
    )
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24
    shared_test_username: str | None = None
    shared_test_password: str | None = None
    shared_test_display_name: str = "Shared Tester"
    credential_encryption_key: str | None = None

    # CORS 允许的源（逗号分隔或 JSON 数组）；生产环境必须设置具体值
    cors_origins: list[str] = Field(default_factory=_default_cors_origins)

    # File upload limits
    max_upload_size_mb: int = 100  # 单文件上传最大 MB
    max_upload_size_bytes: int = 100 * 1024 * 1024

    # Rate limiting
    rate_limit_enabled: bool = True
    rate_limit_auth_per_minute: int = 10  # 登录/注册每分钟最大请求数
    rate_limit_api_per_minute: int = 120  # 普通 API 每分钟最大请求数
    rate_limit_api_global_per_minute: int = 1200
    rate_limit_inference_per_minute: int = 600  # 每个部署 API Key 每分钟推理数
    rate_limit_strict_per_minute: int = 10  # 敏感操作 (删除/停止) 每分钟

    # Password policy
    password_min_length: int = 8
    password_require_digit: bool = True
    password_require_special: bool = False
    password_max_failed_attempts: int = 5  # 锁定阈值
    password_lockout_minutes: int = 15  # 锁定时间

    # Explicitly enabled passwordless test account for integration builds.
    # Keep disabled on every public/production deployment.
    auth_test_login_enabled: bool = False
    auth_test_username: str = "wave_test"
    auth_test_display_name: str = "WAVE 测试账号"

    # Database connection pool (PostgreSQL/MySQL)
    database_pool_size: int = 10
    database_max_overflow: int = 20
    database_pool_timeout_seconds: int = 30

    # 日志级别：DEBUG / INFO / WARNING / ERROR
    log_level: str = "INFO"

    # 日志持久化配置
    log_dir: str = Field(default_factory=_default_log_dir)  # 日志文件目录
    log_file_enabled: bool = True  # 是否启用文件日志
    log_file_max_bytes: int = 10 * 1024 * 1024  # 单个日志文件最大 10MB
    log_file_backup_count: int = 10  # 保留 10 个历史日志文件
    log_db_enabled: bool = True  # 是否启用数据库日志（ERROR/WARNING 级别写入数据库）
    log_db_retention_days: int = 90  # 数据库日志保留天数

    # Huawei OBS (optional — unset => local file storage under data/files)
    hw_ak: str | None = None
    hw_sk: str | None = None
    hw_region: str = "cn-east-3"
    obs_bucket: str | None = None
    obs_enabled: bool = True
    obs_url: str | None = None  # e.g. https://my-bucket.obs.cn-east-3.myhuaweicloud.com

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

    # GitHub OAuth (optional)
    github_client_id: str | None = None
    github_client_secret: str | None = None
    github_redirect_uri: str | None = None

    # WeChat Open Platform (optional)
    wechat_app_id: str | None = None
    wechat_app_secret: str | None = None
    wechat_redirect_uri: str | None = None
    # WeChat Open Platform reviewed HarmonyOS/mobile application.
    # Mobile and website applications normally have different AppIDs.
    wechat_mobile_app_id: str | None = None
    wechat_mobile_app_secret: str | None = None

    # Huawei Consumer Account (optional)
    huawei_consumer_client_id: str | None = None
    huawei_consumer_client_secret: str | None = None
    huawei_consumer_redirect_uri: str | None = None

    # OAuth completion targets. Provider redirect URIs above must point to
    # /api/v1/auth/oauth/<provider>/callback on this backend.
    oauth_web_callback_uri: str = "http://localhost:5173/auth/callback"
    oauth_app_callback_uri: str = "waveapp://oauth/callback"
    oauth_flow_expire_minutes: int = 10
    oauth_grant_expire_seconds: int = 90

    # CodeArts Repo API (optional)
    codearts_base_url: str | None = (
        None  # e.g. https://devcloud.cn-north-4.huaweicloud.com
    )
    codearts_token: str | None = None

    # Huawei cloud training/deploy integrations (optional; Backend B)
    modelarts_project_id: str | None = None
    huawei_project_id: str | None = None  # alias for modelarts_project_id
    modelarts_endpoint: str | None = None
    huawei_modelarts_workspace_id: str | None = None
    huawei_modelarts_pool_id: str | None = None
    modelarts_flavor_id: str | None = None
    modelarts_flavor_map: str | None = None
    huawei_obs_data_bucket: str | None = None
    huawei_obs_artifact_bucket: str | None = None
    huawei_billing_enabled: bool = True
    huawei_bss_endpoint: str = "https://bss.myhuaweicloud.com"
    huawei_billing_portal_url: str = "https://account.huaweicloud.com/usercenter/"
    huawei_swr_image: str | None = None
    # Preset ModelArts engine + OBS code directory can be used without building SWR.
    modelarts_engine_id: str | None = None
    huawei_obs_code_uri: str | None = None
    modelarts_boot_file: str | None = None
    modelarts_project_training_enabled: bool = False
    swr_endpoint: str | None = None
    swr_namespace: str | None = None
    functiongraph_endpoint: str | None = None
    functiongraph_urn: str | None = None
    huawei_project_id: str | None = None

    # Compute market live provider preflight. Default remains simulation so
    # local demos never create billable resources by accident.
    wave_compute_provider_mode: str = "simulation"
    compute_mock_grant_enabled: bool = False
    account_immediate_delete_enabled: bool = False
    autodl_api_base: str = "https://api.autodl.com"
    autodl_enable_real_create: bool = False
    autodl_smoke_training: bool = False
    autodl_project_training_enabled: bool = False
    autodl_auto_power_off_after_training: bool = True
    autodl_ssh_wait_seconds: int = 300
    autodl_lifecycle_wait_seconds: int = 300
    autodl_training_timeout_seconds: int = 1800
    autodl_max_dataset_images: int = 100
    autodl_max_dataset_bytes: int = 256 * 1024 * 1024
    autodl_token: str | None = None
    autodl_default_data_centers: str | None = None
    autodl_image_uuid: str | None = None
    autodl_gpu_spec_uuid_rtx_3080: str | None = None
    autodl_gpu_spec_uuid_rtx_3090: str | None = "v-48g-350w"
    autodl_gpu_spec_uuid_rtx_4080: str | None = "v-32g-p"
    autodl_gpu_spec_uuid_rtx_4090: str | None = "v-48g"
    autodl_gpu_spec_uuid_rtx_5090: str | None = "5090-p"
    autodl_gpu_spec_uuid_rtx_5090d: str | None = None
    autodl_gpu_spec_uuid_h800: str | None = "h800"
    autodl_gpu_spec_uuid_rtx_pro_6000: str | None = "pro6000-p"
    autodl_gpu_spec_uuid_rtx_4090d: str | None = "4090D"

    # Alibaba Cloud PAI-DLC managed training (optional)
    aliyun_region: str = "cn-hangzhou"
    aliyun_access_key_id: str | None = None
    aliyun_access_key_secret: str | None = None
    aliyun_pai_endpoint: str | None = None
    aliyun_pai_workspace_id: str | None = None
    aliyun_pai_resource_id: str | None = None
    aliyun_pai_ecs_spec: str | None = None
    aliyun_oss_data_uri: str | None = None
    aliyun_oss_artifact_uri: str | None = None
    aliyun_acr_image: str | None = None
    aliyun_project_training_enabled: bool = False

    # Training Agent ingest (POST /api/jobs/{id}/metrics|logs); header X-Agent-Token
    job_agent_secret: str | None = None
    wave_training_agent_enabled: bool = False
    wave_training_python: str = ""
    wave_training_agent_runner_id: str = "local-gpu"

    # Remote GPU server via SSH (for training dispatch)
    wave_ssh_host: str | None = None
    wave_ssh_port: int = 22
    wave_ssh_user: str | None = None
    wave_ssh_key_path: str | None = (
        None  # path to private key, or use ~/.ssh/id_rsa if unset
    )
    wave_ssh_remote_root: str = "~/wave-runs"

    # Auto-annotation GPU service
    wave_annotator_url: str | None = None  # e.g. "http://annotator.internal:8090"
    wave_annotator_token: str | None = None  # shared auth token
    wave_annotator_timeout: float = 300.0  # HTTP timeout seconds
    wave_annotator_default_model: str = "yolov8n"
    # Origin the GPU service should use to fetch images/weights we serve via
    # /api/media/*. On a single host the default works; a separate GPU box needs
    # this set to an address reachable from that box.
    wave_annotator_media_base: str | None = None

    # 后台云作业同步 worker 轮询间隔 (秒)
    wave_job_sync_interval_seconds: float = 30.0
    # Production should run ``python -m app.tasks.job_sync_worker`` as one
    # dedicated process. Enable this only for single-process local development.
    wave_job_sync_embedded: bool = False
    huawei_artifact_verify_max_bytes: int = 512 * 1024 * 1024
    huawei_artifact_verify_timeout_seconds: float = 120.0

    # WAVE Agent / Executor
    agent_llm_api_key: str | None = (
        None  # WAVE Agent LLM key (defaults to openai_api_key)
    )
    agent_enabled: bool = False  # 启用实验性 WAVE Agent 页面
    executor_auth_token: str | None = None  # Executor 设备鉴权 token

    # Unified WAVE Agent / MCP. Public production deployments should set the
    # externally reachable HTTPS origin and exact allowed host patterns.
    vela_enabled: bool = True
    vela_public_base_url: str = "http://localhost:5000"
    vela_llm_provider: str = "deepseek"
    # Provider-specific credentials. DeepSeek/Pangu must never inherit an
    # OpenAI-compatible key.
    vela_deepseek_base_url: str = "https://api.deepseek.com"
    vela_deepseek_api_key: str | None = None
    vela_deepseek_model: str = "deepseek-v4-flash"
    vela_pangu_base_url: str = "https://api.modelarts-maas.com/v2"
    # Legacy full endpoint override. Prefer VELA_PANGU_BASE_URL for MaaS V2.
    vela_pangu_endpoint: str | None = None
    vela_pangu_api_key: str | None = None
    vela_pangu_model: str = "openpangu-2.0-flash"
    vela_pangu_auth_header: str = "Authorization"
    vela_pangu_auth_scheme: str = "Bearer"
    vela_openai_compatible_base_url: str | None = None
    vela_openai_compatible_api_key: str | None = None
    vela_openai_compatible_model: str | None = None
    # Legacy generic VELA_* values are accepted only for openai_compatible.
    vela_llm_base_url: str | None = None
    vela_llm_api_key: str | None = None
    vela_llm_model: str | None = None
    vela_llm_timeout_seconds: float = 45.0
    vela_mcp_allowed_hosts: list[str] = Field(
        default_factory=_default_mcp_allowed_hosts
    )
    vela_mcp_allowed_origins: list[str] = Field(
        default_factory=lambda: [
            "http://127.0.0.1:*",
            "http://localhost:*",
            "http://testserver",
        ]
    )

    # 显式生产模式标记（默认 False）。设为 true 后会启用严格的安全检查：
    # - JWT_SECRET 不得为默认值
    # - CORS_ORIGINS 不得为通配符
    # - DATABASE_URL 不得为 SQLite
    wave_production: bool = False

    data_dir: str = Field(default_factory=_default_data_dir)

    # Copilot (LangGraph LLM workflow)
    copilot_enabled: bool = True
    # Provider preset: openai | mimo | mimo_cn | custom（见 copilot/llm_providers.py）
    copilot_llm_provider: str = "custom"
    openai_api_key: str | None = None
    openai_base_url: str | None = None
    copilot_model: str = "gpt-4o-mini"
    copilot_max_steps: int = 12
    copilot_require_approval: bool = True

    @field_validator("wave_compute_provider_mode", mode="before")
    @classmethod
    def normalize_compute_provider_mode(cls, value: object) -> object:
        if not isinstance(value, str):
            return value
        normalized = value.strip()
        if (
            len(normalized) >= 2
            and normalized[0] == normalized[-1]
            and normalized[0] in {"'", '"'}
        ):
            normalized = normalized[1:-1].strip()
        normalized = normalized.lower()
        if normalized not in {"simulation", "live", "local"}:
            raise ValueError(
                "WAVE_COMPUTE_PROVIDER_MODE must be simulation, live, or local"
            )
        return normalized

    @model_validator(mode="after")
    def enforce_local_only_edition(self) -> "Settings":
        if self.wave_edition.strip().lower() == "client":
            self.wave_local_only = True
        if not self.wave_local_only:
            return self

        self.wave_edition = "client"
        if not self.database_url.startswith("sqlite:///"):
            self.database_url = _default_sqlite_url()

        # Local storage only.
        self.obs_enabled = False
        self.hw_ak = None
        self.hw_sk = None
        self.obs_bucket = None
        self.obs_url = None

        # No cloud/remote compute or billing credentials.
        self.wave_compute_provider_mode = "local"
        self.autodl_enable_real_create = False
        self.autodl_smoke_training = False
        self.autodl_project_training_enabled = False
        self.autodl_token = None
        self.modelarts_project_training_enabled = False
        self.modelarts_project_id = None
        self.modelarts_endpoint = None
        self.huawei_billing_enabled = False
        self.aliyun_project_training_enabled = False
        self.aliyun_access_key_id = None
        self.aliyun_access_key_secret = None
        self.wave_ssh_host = None
        self.wave_ssh_key_path = None

        # Offline authentication and Agent behavior.
        self.oidc_issuer = None
        self.oidc_client_id = None
        self.oidc_client_secret = None
        self.github_client_id = None
        self.github_client_secret = None
        self.wechat_app_id = None
        self.wechat_app_secret = None
        self.wechat_mobile_app_id = None
        self.wechat_mobile_app_secret = None
        self.huawei_consumer_client_id = None
        self.huawei_consumer_client_secret = None
        self.auth_test_login_enabled = False
        self.codearts_base_url = None
        self.codearts_token = None
        self.agent_enabled = False
        self.vela_enabled = False
        self.copilot_enabled = False
        return self

    @model_validator(mode="after")
    def validate_login_safety(self) -> "Settings":
        app_callback = urlparse(self.oauth_app_callback_uri)
        if (
            app_callback.scheme.lower() != "waveapp"
            or app_callback.netloc.lower() != "oauth"
            or app_callback.path != "/callback"
            or app_callback.params
            or app_callback.query
            or app_callback.fragment
        ):
            raise ValueError("OAUTH_APP_CALLBACK_URI 必须为 waveapp://oauth/callback")
        if not self.wave_production:
            return self
        if self.auth_test_login_enabled:
            raise ValueError("生产环境禁止启用 AUTH_TEST_LOGIN_ENABLED")
        if self.huawei_iam_demo:
            raise ValueError("生产环境禁止启用 HUAWEI_IAM_DEMO")
        normalized_jwt_secret = self.jwt_secret.strip().lower()
        if (
            len(self.jwt_secret.strip()) < 32
            or normalized_jwt_secret.startswith("change-me")
            or normalized_jwt_secret.startswith("replace-")
            or self.jwt_secret == "change-me-in-production-use-long-random"
        ):
            raise ValueError("生产环境 JWT_SECRET 必须为至少 32 字符的随机密钥")
        if not self.database_url.strip() or self.database_url.lower().startswith(
            "sqlite"
        ):
            raise ValueError("生产环境 DATABASE_URL 必须使用 RDS/GaussDB 等外部数据库")
        if not self.cors_origins or any(
            origin.strip() == "*" for origin in self.cors_origins
        ):
            raise ValueError("生产环境 CORS_ORIGINS 禁止使用通配符")
        if any(
            not origin.strip().lower().startswith("https://")
            for origin in self.cors_origins
        ):
            raise ValueError("生产环境 CORS_ORIGINS 必须全部使用 HTTPS")
        if not self.oauth_web_callback_uri.lower().startswith("https://"):
            raise ValueError("生产环境 OAUTH_WEB_CALLBACK_URI 必须使用 HTTPS")
        provider_configs = (
            (
                "GitHub",
                self.github_client_id,
                self.github_client_secret,
                self.github_redirect_uri,
            ),
            (
                "WeChat",
                self.wechat_app_id,
                self.wechat_app_secret,
                self.wechat_redirect_uri,
            ),
            (
                "Huawei Consumer",
                self.huawei_consumer_client_id,
                self.huawei_consumer_client_secret,
                self.huawei_consumer_redirect_uri,
            ),
        )
        for name, client_id, client_secret, redirect_uri in provider_configs:
            configured = tuple(
                bool(value and value.strip())
                for value in (client_id, client_secret, redirect_uri)
            )
            if any(configured) and not all(configured):
                raise ValueError(f"生产环境 {name} OAuth 配置必须完整")
        wechat_mobile_configured = tuple(
            bool(value and value.strip())
            for value in (self.wechat_mobile_app_id, self.wechat_mobile_app_secret)
        )
        if any(wechat_mobile_configured) and not all(wechat_mobile_configured):
            raise ValueError("生产环境 WeChat Mobile OAuth 配置必须完整")
        provider_callbacks = (
            self.github_redirect_uri,
            self.wechat_redirect_uri,
            self.huawei_consumer_redirect_uri,
        )
        if any(
            callback and not callback.lower().startswith("https://")
            for callback in provider_callbacks
        ):
            raise ValueError("生产环境 Provider OAuth 回调必须使用 HTTPS")
        return self

    def copilot_checkpoint_path(self) -> str:
        return str(_BACKEND_ROOT / "data" / "copilot_checkpoints.db")


@lru_cache
def get_settings() -> Settings:
    return Settings()
