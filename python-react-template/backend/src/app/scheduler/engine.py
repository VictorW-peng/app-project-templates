"""APScheduler 生命周期与通用周期任务注册。"""

from collections.abc import Callable

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.interval import IntervalTrigger


class SchedulerEngine:
    def __init__(self, interval_seconds: int) -> None:
        self._interval_seconds = interval_seconds
        self._scheduler = BackgroundScheduler()

    def add_interval_job(
        self,
        job_id: str,
        callback: Callable[[], object],
        *,
        interval_seconds: int | None = None,
    ) -> None:
        self._scheduler.add_job(
            callback,
            trigger=IntervalTrigger(seconds=interval_seconds or self._interval_seconds),
            id=job_id,
            replace_existing=True,
        )

    def start(self) -> None:
        if not self._scheduler.running:
            self._scheduler.start()

    def shutdown(self) -> None:
        if self._scheduler.running:
            self._scheduler.shutdown(wait=False)

    def status(self) -> dict[str, object]:
        return {
            "running": self._scheduler.running,
            "jobs": [job.id for job in self._scheduler.get_jobs()],
            "interval_seconds": self._interval_seconds,
        }
