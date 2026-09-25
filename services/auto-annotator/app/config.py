from __future__ import annotations

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="WAVE_ANNOT_",
        env_file=".env",
        extra="ignore",
        protected_namespaces=("settings_",),
    )

    host: str = "0.0.0.0"
    port: int = 8090
    auth_token: str | None = None
    # Runtime refuses to serve requests without an auth token unless this is
    # explicitly set — an unauthenticated GPU box is a free compute/storage
    # proxy for anyone who can reach the port.
    allow_unauthenticated: bool = False
    device: str = "0"

    model_cache_dir: str = "/models/cache"
    max_cached_models: int = 3
    max_image_bytes: int = 20 * 1024 * 1024
    max_model_bytes: int = 1024 * 1024 * 1024
    max_concurrent_fetches: int = 8

    # Empty means "any host": acceptable for an air-gapped GPU host, but a
    # public deployment should pin the OBS/CDN hostnames it actually fetches from.
    # Kept as a raw string because pydantic-settings JSON-decodes list fields
    # from the environment before validators run; see allowed_host_list.
    allowed_hosts: str = ""

    default_imgsz: int = 640
    default_confidence: float = 0.25
    default_iou: float = 0.45
    request_timeout: float = 120.0

    @property
    def allowed_host_list(self) -> list[str]:
        """Parse the comma-separated ``WAVE_ANNOT_ALLOWED_HOSTS`` value."""
        return [host.strip() for host in self.allowed_hosts.split(",") if host.strip()]


def get_settings() -> Settings:
    return Settings()
