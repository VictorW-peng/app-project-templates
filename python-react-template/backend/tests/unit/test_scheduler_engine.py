from app.scheduler.engine import SchedulerEngine


def test_scheduler_registers_named_interval_job() -> None:
    engine = SchedulerEngine(interval_seconds=300)

    engine.add_interval_job("cleanup", lambda: None, interval_seconds=60)

    status = engine.status()
    assert status["jobs"] == ["cleanup"]
    assert status["interval_seconds"] == 300
