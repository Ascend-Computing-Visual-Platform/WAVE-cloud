from __future__ import annotations

from types import SimpleNamespace

import app.database as database_module
from sqlalchemy.orm import Session

from app.database import Base, SessionLocal, engine


def test_engine_exists() -> None:
    """Test that database engine is initialized."""
    assert engine is not None


def test_sessionlocal_factory() -> None:
    """Test SessionLocal factory creates sessions."""
    session = SessionLocal()
    assert session is not None
    assert isinstance(session, Session)
    session.close()


def test_get_db_generator(db: Session) -> None:
    """Test get_db dependency returns a valid session."""
    assert db is not None
    assert isinstance(db, Session)


def test_base_metadata_exists() -> None:
    """Test that Base has metadata."""
    assert Base.metadata is not None
    assert len(Base.metadata.tables) > 0


def test_database_tables_created(db: Session) -> None:
    """Test that database tables are created."""
    tables = Base.metadata.tables.keys()
    assert "users" in tables
    assert "datasets" in tables
    assert "dataset_images" in tables
    assert "annotation_tasks" in tables


def _cloud_db_settings(url: str) -> SimpleNamespace:
    return SimpleNamespace(
        database_url=url,
        database_pool_recycle_seconds=280,
        database_pool_size=10,
        database_max_overflow=20,
        database_pool_timeout_seconds=30,
        database_connect_timeout_seconds=5,
        database_ssl_ca=None,
    )


def test_mysql_engine_uses_driver_connect_timeout(monkeypatch) -> None:
    captured: dict = {}
    monkeypatch.setattr(
        database_module,
        "get_settings",
        lambda: _cloud_db_settings("mysql+pymysql://wave:pw@db.example/wave"),
    )
    monkeypatch.setattr(
        database_module,
        "create_engine",
        lambda url, **kwargs: captured.update(url=url, **kwargs) or object(),
    )

    database_module._engine()

    assert captured["connect_args"]["connect_timeout"] == 5


def test_postgresql_engine_uses_driver_connect_timeout(monkeypatch) -> None:
    captured: dict = {}
    monkeypatch.setattr(
        database_module,
        "get_settings",
        lambda: _cloud_db_settings("postgresql+psycopg://wave:pw@db.example/wave"),
    )
    monkeypatch.setattr(
        database_module,
        "create_engine",
        lambda url, **kwargs: captured.update(url=url, **kwargs) or object(),
    )

    database_module._engine()

    assert captured["connect_args"]["connect_timeout"] == 5
