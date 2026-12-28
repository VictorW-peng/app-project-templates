"""存活、就绪和 Prometheus 指标处理函数。"""

from fastapi import APIRouter, Request, Response, status

from app.api.schemas import LivenessResponse, ReadinessResponse
from app.bootstrap.state import get_state
from app.db.session import check_database

router = APIRouter(tags=["health"])


@router.get("/health/liveness", response_model=LivenessResponse)
def liveness() -> LivenessResponse:
    return LivenessResponse(status="ok")


@router.get("/health/readiness", response_model=ReadinessResponse)
def readiness(request: Request, response: Response) -> ReadinessResponse:
    state = get_state(request)
    ok = check_database(state.database_engine)
    if ok and getattr(request.app.state, "verify_enrollment", False) and state.settings.database.dialect == "postgresql":
        from app.bootstrap.database import healthy
        ok = healthy(state.database_engine, state.settings)
    state.metrics.record_database_readiness(ok)
    if not ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return ReadinessResponse(status="error", database="error")
    return ReadinessResponse(status="ok", database="ok")


def metrics_endpoint(request: Request) -> Response:
    payload, content_type = get_state(request).metrics.render()
    return Response(content=payload, media_type=content_type)
