from __future__ import annotations

from sqlalchemy.orm import Session

from app.database import Base, SessionLocal, engine, get_db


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
