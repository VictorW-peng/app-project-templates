"""通用运维端点的 Pydantic 响应模型。

每个端点通过 FastAPI response_model 参数引用对应模型，
确保 OpenAPI 文档自动完整、响应结构统一。
"""
from pydantic import BaseModel


class LivenessResponse(BaseModel):
    """存活探针响应。"""
    status: str


class ReadinessResponse(BaseModel):
    """就绪探针响应。包含数据库连通状态。"""
    status: str
    database: str


class SchedulerStatusResponse(BaseModel):
    """调度器运行状态响应。"""
    running: bool
    jobs: list[str]
    interval_seconds: int
