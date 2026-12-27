"""可替换的只读产线工装台账。"""

from fastapi import APIRouter, Request

from app.api.application_route import ApplicationRoute
from app.bootstrap.state import get_state
from app.system.management import EXAMPLE
from app.system.schemas import ApiError, ExampleList, ExampleResponse, Item
from app.system import tooling


router = APIRouter(
    tags=["business"],
    route_class=ApplicationRoute,
    responses={code: {"model": ApiError} for code in (400, 401, 403, 500)},
)


@router.get("/business/example", operation_id="example")
def example(request: Request) -> ExampleResponse:
    auth = get_state(request).auth_service
    access = request.state.access
    with auth.authorized(access, EXAMPLE) as (tx, _):
        data = ExampleList(
            items=[
                Item(id=row.id, title=row.name, description=f"{row.area} · {row.status} · {row.owner}")
                for row in tooling.ledger()
            ]
        )
        auth.audit(tx, access, 200, EXAMPLE)
        return ExampleResponse(code=200, msg="OK", data=data)
