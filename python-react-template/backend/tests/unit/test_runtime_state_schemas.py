import pytest
from pydantic import ValidationError

from app.api.runtime_state_schemas import (
    RuntimeStateCreate,
    RuntimeStateListQuery,
    RuntimeStateUpdate,
)


def test_create_strips_whitespace_and_enforces_database_lengths() -> None:
    body = RuntimeStateCreate(component="  report-worker  ", status="  ready  ")

    assert body.component == "report-worker"
    assert body.status == "ready"

    with pytest.raises(ValidationError):
        RuntimeStateCreate(component="x" * 121, status="ready")

    with pytest.raises(ValidationError):
        RuntimeStateCreate(component="report-worker", status="x" * 51)


def test_update_requires_at_least_one_non_null_business_field() -> None:
    with pytest.raises(ValidationError):
        RuntimeStateUpdate()

    with pytest.raises(ValidationError):
        RuntimeStateUpdate(component=None)


def test_list_query_uses_bounded_cursor_pagination() -> None:
    query = RuntimeStateListQuery(limit=100, cursor=42, sort_order="asc")

    assert query.limit == 100
    assert query.cursor == 42

    with pytest.raises(ValidationError):
        RuntimeStateListQuery(limit=101)

    with pytest.raises(ValidationError):
        RuntimeStateListQuery(cursor=0)
