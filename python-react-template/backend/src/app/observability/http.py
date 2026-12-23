"""HTTP 请求指标中间件。

拦截所有 HTTP 请求，记录方法、路径、状态码和耗时到 Prometheus 指标。
通过 install_http_metrics(app, metrics=...) 安装到 FastAPI 应用。
"""
import time
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response

from app.observability.metrics import AppMetrics


def install_http_metrics(app: FastAPI, *, metrics: AppMetrics) -> None:
    @app.middleware("http")
    async def metrics_middleware(
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        started = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception:
            duration = time.perf_counter() - started
            metrics.record_http_request(
                request.method,
                request.url.path,
                500,
                duration,
            )
            raise

        duration = time.perf_counter() - started
        metrics.record_http_request(
            request.method,
            request.url.path,
            response.status_code,
            duration,
        )
        return response
