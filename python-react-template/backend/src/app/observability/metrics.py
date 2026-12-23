"""Prometheus 兼容指标集合。

AppMetrics 使用私有 CollectorRegistry（非全局默认），避免测试或多应用场景下的指标冲突。

覆盖范围：
- HTTP 请求计数和延迟（method/path/status_code）
- 数据库就绪状态
"""
from prometheus_client import CONTENT_TYPE_LATEST, CollectorRegistry, Counter, Gauge, Histogram, generate_latest


class AppMetrics:
    def __init__(self, namespace: str) -> None:
        self.registry = CollectorRegistry()
        self.http_requests_total = Counter(
            "http_requests_total",
            "Total HTTP requests",
            ["method", "path", "status_code"],
            namespace=namespace,
            registry=self.registry,
        )
        self.http_request_duration_seconds = Histogram(
            "http_request_duration_seconds",
            "HTTP request duration",
            ["method", "path"],
            namespace=namespace,
            registry=self.registry,
        )
        self.database_readiness_state = Gauge(
            "database_readiness_state",
            "Database readiness state",
            namespace=namespace,
            registry=self.registry,
        )
        self.database_readiness_total = Counter(
            "database_readiness_total",
            "Database readiness checks",
            ["status"],
            namespace=namespace,
            registry=self.registry,
        )

    def record_http_request(self, method: str, path: str, status_code: int, duration_seconds: float) -> None:
        status = str(status_code)
        self.http_requests_total.labels(method=method, path=path, status_code=status).inc()
        self.http_request_duration_seconds.labels(method=method, path=path).observe(duration_seconds)

    def record_database_readiness(self, ok: bool) -> None:
        self.database_readiness_state.set(1 if ok else 0)
        self.database_readiness_total.labels(status="ok" if ok else "error").inc()

    def render(self) -> tuple[bytes, str]:
        return generate_latest(self.registry), CONTENT_TYPE_LATEST
