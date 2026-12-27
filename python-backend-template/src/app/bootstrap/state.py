"""应用级共享资源容器。"""

from dataclasses import dataclass

from fastapi import Request
from sqlalchemy import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings
from app.observability.metrics import AppMetrics
from app.repositories.runtime_state_repository import RuntimeStateRepository
from app.scheduler.engine import SchedulerEngine
from app.system.repository import SystemRepository
from app.system.service import AuthService
from app.system.management import Management
from app.system.agent_access import AgentAccess
from app.system.xinjing import Xinjing


@dataclass(frozen=True, slots=True)
class AppState:
    settings: Settings
    database_engine: Engine
    session_factory: sessionmaker[Session]
    runtime_state_repository: RuntimeStateRepository
    system_repository: SystemRepository
    auth_service: AuthService
    management: Management
    agent_access: AgentAccess | None
    xinjing: Xinjing | None
    scheduler_engine: SchedulerEngine
    metrics: AppMetrics


def get_state(request: Request) -> AppState:
    state = getattr(request.app.state, "app_state", None)
    if not isinstance(state, AppState):
        raise RuntimeError("application state is not initialized")
    return state
