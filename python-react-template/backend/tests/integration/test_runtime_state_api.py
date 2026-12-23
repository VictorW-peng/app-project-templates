from datetime import datetime

from app.core.errors import ResourceAlreadyExistsError, ResourceVersionConflictError
from tests.conftest import make_client


def runtime_state(*, version: int = 0) -> dict:
    timestamp = datetime.fromisoformat("2026-07-22T09:00:00+08:00")
    return {
        "id": 7,
        "component": "report-worker",
        "status": "ready",
        "version": version,
        "created_at": timestamp,
        "updated_at": timestamp,
        "created_by": "SYSTEM",
        "updated_by": "SYSTEM",
    }


class FakeRuntimeStateRepository:
    def __init__(self) -> None:
        self.item = runtime_state()
        self.last_list_query: dict | None = None
        self.last_actor_id: str | None = None
        self.create_error: Exception | None = None
        self.update_error: Exception | None = None

    def list_page(self, **query) -> dict:
        self.last_list_query = query
        return {
            "items": [self.item],
            "limit": query["limit"],
            "next_cursor": None,
            "has_more": False,
        }

    def get(self, state_id: int) -> dict | None:
        return self.item if state_id == self.item["id"] else None

    def create(self, *, component: str, status: str, actor_id: str) -> dict:
        if self.create_error:
            raise self.create_error
        self.last_actor_id = actor_id
        return {**self.item, "component": component, "status": status}

    def update(
        self,
        state_id: int,
        *,
        component: str | None,
        status: str | None,
        expected_version: int,
        actor_id: str,
    ) -> dict | None:
        if self.update_error:
            raise self.update_error
        if state_id != self.item["id"]:
            return None
        self.last_actor_id = actor_id
        return {
            **self.item,
            "component": component or self.item["component"],
            "status": status or self.item["status"],
            "version": expected_version + 1,
        }

    def delete(
        self,
        state_id: int,
        *,
        expected_version: int,
        actor_id: str,
    ) -> bool:
        self.last_actor_id = actor_id
        return state_id == self.item["id"] and expected_version == self.item["version"]


def test_list_endpoint_exposes_bounded_cursor_contract() -> None:
    repository = FakeRuntimeStateRepository()
    client = make_client(runtime_state_repository=repository)

    response = client.get(
        "/api/demo/states",
        params={
            "limit": 25,
            "cursor": 99,
            "component": "report-worker",
            "status": "ready",
            "sort_order": "asc",
        },
    )

    assert response.status_code == 200
    assert response.json()["limit"] == 25
    assert response.json()["items"][0]["version"] == 0
    assert repository.last_list_query == {
        "limit": 25,
        "cursor": 99,
        "component": "report-worker",
        "status": "ready",
        "sort_order": "asc",
    }


def test_detail_and_mutation_endpoints_use_etag_optimistic_locking() -> None:
    repository = FakeRuntimeStateRepository()
    client = make_client(runtime_state_repository=repository)

    detail = client.get("/api/demo/states/7")
    assert detail.status_code == 200
    assert detail.headers["etag"] == '"0"'

    updated = client.patch(
        "/api/demo/states/7",
        headers={"If-Match": '"0"'},
        json={"status": "running"},
    )
    assert updated.status_code == 200
    assert updated.headers["etag"] == '"1"'
    assert updated.json()["status"] == "running"
    assert repository.last_actor_id == "SYSTEM"

    deleted = client.delete("/api/demo/states/7", headers={"If-Match": '"0"'})
    assert deleted.status_code == 204
    assert deleted.content == b""


def test_crud_errors_have_one_stable_response_shape() -> None:
    repository = FakeRuntimeStateRepository()
    client = make_client(runtime_state_repository=repository)

    not_found = client.get("/api/demo/states/404")
    assert not_found.status_code == 404
    assert not_found.json() == {
        "error": {
            "code": "resource_not_found",
            "message": "runtime state not found",
            "details": None,
        }
    }

    invalid_version = client.patch(
        "/api/demo/states/7",
        headers={"If-Match": "not-a-version"},
        json={"status": "running"},
    )
    assert invalid_version.status_code == 400
    assert invalid_version.json()["error"]["code"] == "invalid_request"

    invalid_body = client.patch(
        "/api/demo/states/7",
        headers={"If-Match": '"0"'},
        json={},
    )
    assert invalid_body.status_code == 422
    assert invalid_body.json()["error"]["code"] == "validation_error"
    assert all(
        "input" not in detail for detail in invalid_body.json()["error"]["details"]
    )


def test_unique_and_version_conflicts_return_http_409() -> None:
    repository = FakeRuntimeStateRepository()
    client = make_client(runtime_state_repository=repository)

    repository.create_error = ResourceAlreadyExistsError("component already exists")
    duplicate = client.post(
        "/api/demo/states",
        json={"component": "report-worker", "status": "ready"},
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "resource_already_exists"

    repository.update_error = ResourceVersionConflictError("runtime state was modified")
    conflict = client.patch(
        "/api/demo/states/7",
        headers={"If-Match": '"0"'},
        json={"status": "running"},
    )
    assert conflict.status_code == 409
    assert conflict.json()["error"]["code"] == "resource_version_conflict"
