"""应用共享资源的启动与关闭。"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from sqlalchemy import Engine

from app.scheduler.engine import SchedulerEngine


def build_lifespan(
    scheduler_engine: SchedulerEngine,
    database_engine: Engine,
    *,
    scheduler_enabled: bool,
):
    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        if scheduler_enabled:
            scheduler_engine.start()
        try:
            yield
        finally:
            if scheduler_enabled:
                scheduler_engine.shutdown()
            database_engine.dispose()

    return lifespan
