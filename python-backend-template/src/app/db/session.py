"""数据库引擎、会话工厂和就绪检查。"""

from sqlalchemy import Engine, create_engine, select
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import DatabaseSettings


def _connect_args(settings: DatabaseSettings) -> dict[str, int]:
    # psycopg 使用 connect_timeout（秒），python-oracledb 使用 tcp_connect_timeout（秒）。
    key = "tcp_connect_timeout" if settings.dialect == "oracle" else "connect_timeout"
    return {key: settings.connect_timeout_seconds}


def build_engine(settings: DatabaseSettings) -> Engine:
    return create_engine(
        settings.url,
        hide_parameters=True,
        pool_size=settings.pool_size,
        max_overflow=settings.max_overflow,
        pool_timeout=settings.pool_timeout_seconds,
        pool_recycle=settings.pool_recycle_seconds,
        pool_pre_ping=settings.pool_pre_ping,
        connect_args=_connect_args(settings),
        execution_options={"schema_translate_map": {"app": settings.schema}},
    )


def build_session_factory(engine: Engine) -> sessionmaker[Session]:
    return sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def check_database(engine: Engine) -> bool:
    try:
        with engine.connect() as connection:
            connection.execute(select(1))
        return True
    except Exception:
        return False
