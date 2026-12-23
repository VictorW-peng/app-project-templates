"""可替换的生产级 CRUD 示例接口。"""

import re
from typing import Annotated

from fastapi import APIRouter, Depends, Header, Query, Request, Response, status

from app.api.runtime_state_schemas import (
    ErrorResponse,
    RuntimeStateCreate,
    RuntimeStateItem,
    RuntimeStateListQuery,
    RuntimeStatePage,
    RuntimeStateUpdate,
)
from app.bootstrap.state import get_state
from app.core.errors import InvalidRequestError, ResourceNotFoundError


router = APIRouter(
    prefix="/demo/states",
    tags=["demo"],
    responses={
        400: {"model": ErrorResponse, "description": "请求版本头格式错误"},
        404: {"model": ErrorResponse, "description": "资源不存在"},
        409: {"model": ErrorResponse, "description": "唯一键或并发版本冲突"},
        422: {"model": ErrorResponse, "description": "请求参数校验失败"},
    },
)
_ETAG_PATTERN = re.compile(r'^"(0|[1-9][0-9]*)"$')


def get_actor_id(request: Request) -> str:
    """读取认证中间件写入的操作者；无认证的脚手架示例使用 SYSTEM。"""
    actor_id = getattr(request.state, "actor_id", None)
    if isinstance(actor_id, str) and 0 < len(actor_id.strip()) <= 64:
        return actor_id.strip()
    return "SYSTEM"


def parse_expected_version(if_match: Annotated[str, Header(alias="If-Match")]) -> int:
    match = _ETAG_PATTERN.fullmatch(if_match.strip())
    if match is None:
        raise InvalidRequestError(
            'If-Match must be a quoted non-negative version, for example "0"'
        )
    return int(match.group(1))


def set_version_etag(response: Response, item: dict) -> None:
    response.headers["ETag"] = f'"{item["version"]}"'


@router.get("", response_model=RuntimeStatePage)
def list_states(
    query: Annotated[RuntimeStateListQuery, Query()],
    request: Request,
) -> dict:
    repository = get_state(request).runtime_state_repository
    return repository.list_page(**query.model_dump())


@router.get("/{state_id}", response_model=RuntimeStateItem)
def get_state_by_id(state_id: int, request: Request, response: Response) -> dict:
    repository = get_state(request).runtime_state_repository
    item = repository.get(state_id)
    if item is None:
        raise ResourceNotFoundError("runtime state not found")
    set_version_etag(response, item)
    return item


@router.post("", response_model=RuntimeStateItem, status_code=status.HTTP_201_CREATED)
def create_state(
    body: RuntimeStateCreate, request: Request, response: Response
) -> dict:
    repository = get_state(request).runtime_state_repository
    item = repository.create(
        component=body.component,
        status=body.status,
        actor_id=get_actor_id(request),
    )
    set_version_etag(response, item)
    return item


@router.patch("/{state_id}", response_model=RuntimeStateItem)
def update_state(
    state_id: int,
    body: RuntimeStateUpdate,
    request: Request,
    response: Response,
    expected_version: Annotated[int, Depends(parse_expected_version)],
) -> dict:
    repository = get_state(request).runtime_state_repository
    item = repository.update(
        state_id,
        component=body.component,
        status=body.status,
        expected_version=expected_version,
        actor_id=get_actor_id(request),
    )
    if item is None:
        raise ResourceNotFoundError("runtime state not found")
    set_version_etag(response, item)
    return item


@router.delete("/{state_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_state(
    state_id: int,
    request: Request,
    expected_version: Annotated[int, Depends(parse_expected_version)],
) -> Response:
    repository = get_state(request).runtime_state_repository
    deleted = repository.delete(
        state_id,
        expected_version=expected_version,
        actor_id=get_actor_id(request),
    )
    if not deleted:
        raise ResourceNotFoundError("runtime state not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
