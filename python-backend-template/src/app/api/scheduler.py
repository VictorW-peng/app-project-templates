"""调度器状态查询接口。

- GET /internal/scheduler/status — 返回调度器运行状态、已注册 Job 列表和调度间隔
"""
from fastapi import APIRouter, Request

from app.api.schemas import SchedulerStatusResponse
from app.bootstrap.state import get_state

router = APIRouter(prefix="/internal/scheduler", tags=["internal"])


@router.get("/status", response_model=SchedulerStatusResponse)
def scheduler_status(request: Request) -> SchedulerStatusResponse:
    return SchedulerStatusResponse(**get_state(request).scheduler_engine.status())
