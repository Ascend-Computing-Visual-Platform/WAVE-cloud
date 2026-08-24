from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings


class Base(DeclarativeBase):
    pass


def _engine():
    settings = get_settings()
    url = settings.database_url
    connect_args: dict = {}
    engine_kwargs: dict = {"pool_pre_ping": True, "connect_args": connect_args}
    if url.startswith("sqlite"):
        connect_args["check_same_thread"] = False
    else:
        pr = settings.database_pool_recycle_seconds
        if pr and pr > 0:
            engine_kwargs["pool_recycle"] = pr
        engine_kwargs["pool_size"] = settings.database_pool_size
        engine_kwargs["max_overflow"] = settings.database_max_overflow
        engine_kwargs["pool_timeout"] = settings.database_pool_timeout_seconds
        connect_timeout = settings.database_connect_timeout_seconds
        if connect_timeout and connect_timeout > 0:
            if "mysql" in url or "mariadb" in url:
                connect_args["connect_timeout"] = connect_timeout
            elif "postgresql" in url or "+psycopg" in url:
                connect_args["connect_timeout"] = connect_timeout
        ca = settings.database_ssl_ca
        if ca:
            if "mysql" in url or "mariadb" in url:
                connect_args["ssl"] = {"ca": ca}
            elif "postgresql" in url or "+psycopg" in url:
                connect_args["sslmode"] = "verify-ca"
                connect_args["sslrootcert"] = ca
    return create_engine(url, **engine_kwargs)


engine = _engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
