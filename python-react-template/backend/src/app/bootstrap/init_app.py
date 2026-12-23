"""FastAPI 应用装配入口。"""

from pathlib import Path

from fastapi import FastAPI

from app.api.error_handlers import install_error_handlers
from app.api.health import metrics_endpoint, router as health_router
from app.api.auth import router as auth_router
from app.api.runtime_states import router as runtime_states_router
from app.api.scheduler import router as scheduler_router
from app.api.system import system_router
from app.bootstrap.state import AppState
from app.bootstrap.static_files import SpaStaticFiles
from app.core.config import Settings, get_settings
from app.core.lifecycle import build_lifespan
from app.db.session import build_engine, build_session_factory
from app.db.sql_mapper import SqlCatalog, SqlMapper
from app.observability.http import install_http_metrics
from app.observability.logging import configure_logging
from app.observability.metrics import AppMetrics
from app.repositories.runtime_state_repository import RuntimeStateRepository
from app.scheduler.engine import SchedulerEngine
from app.system.repository import SystemRepository
from app.system.service import AuthService


def create_app(
    settings: Settings | None = None,
    *,
    runtime_state_repository: RuntimeStateRepository | None = None,
    system_repository: SystemRepository | None = None,
    auth_service: AuthService | None = None,
) -> FastAPI:
    resolved = settings or get_settings()
    configure_logging(resolved.observability, environment=resolved.app.env)

    metrics = AppMetrics(resolved.observability.metrics_namespace)
    database_engine = build_engine(resolved.database)
    session_factory = build_session_factory(database_engine)
    sql_mapper = SqlMapper(
        SqlCatalog.from_directory(Path(__file__).resolve().parents[1] / "sql"),
        dialect=resolved.database.dialect,
        trusted_identifiers={"schema": resolved.database.schema},
    )
    repository = runtime_state_repository or RuntimeStateRepository(
        session_factory=session_factory
    )
    resolved_system_repository = system_repository or SystemRepository(
        session_factory=session_factory,
        sql_mapper=sql_mapper,
    )
    resolved_auth_service = auth_service or AuthService(resolved_system_repository)
    scheduler_engine = SchedulerEngine(
        interval_seconds=resolved.scheduler.interval_seconds
    )

    app = FastAPI(
        title=resolved.app.service_name,
        version=resolved.app.service_version,
        lifespan=build_lifespan(
            scheduler_engine,
            database_engine,
            scheduler_enabled=resolved.scheduler.enabled,
        ),
    )
    app.state.app_state = AppState(
        settings=resolved,
        database_engine=database_engine,
        session_factory=session_factory,
        runtime_state_repository=repository,
        system_repository=resolved_system_repository,
        auth_service=resolved_auth_service,
        scheduler_engine=scheduler_engine,
        metrics=metrics,
    )
    install_error_handlers(app)

    if resolved.observability.metrics_enabled:
        install_http_metrics(app, metrics=metrics)
        app.add_api_route(
            resolved.observability.metrics_path,
            metrics_endpoint,
            methods=["GET"],
            tags=["observability"],
            include_in_schema=False,
        )
    app.include_router(health_router)
    app.include_router(auth_router, prefix=resolved.app.api_prefix)
    app.include_router(runtime_states_router, prefix=resolved.app.api_prefix)
    app.include_router(system_router, prefix=resolved.app.api_prefix)
    app.include_router(scheduler_router)
    if resolved.app.static_dir is not None:
        app.mount(
            "/",
            SpaStaticFiles(
                directory=resolved.app.static_dir,
                protected_prefixes=(
                    resolved.app.api_prefix,
                    "/health",
                    resolved.observability.metrics_path,
                    "/internal",
                ),
            ),
            name="frontend",
        )
    return app
