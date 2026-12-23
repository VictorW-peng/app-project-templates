"""运行时状态 CRUD 的 HTTP 契约。"""

from datetime import datetime
from typing import Annotated, Any, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator


ComponentName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=120),
]
StatusName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=50),
]


class RuntimeStateCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    component: ComponentName
    status: StatusName


class RuntimeStateUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    component: ComponentName | None = None
    status: StatusName | None = None

    @model_validator(mode="after")
    def require_non_null_change(self) -> Self:
        supplied = self.model_fields_set
        if not supplied or any(getattr(self, field) is None for field in supplied):
            raise ValueError("at least one non-null business field is required")
        return self


class RuntimeStateListQuery(BaseModel):
    model_config = ConfigDict(extra="forbid")

    limit: int = Field(default=20, ge=1, le=100)
    cursor: int | None = Field(default=None, ge=1)
    component: ComponentName | None = None
    status: StatusName | None = None
    sort_order: Literal["asc", "desc"] = "desc"


class RuntimeStateItem(BaseModel):
    id: int
    component: str
    status: str
    version: int = Field(ge=0)
    created_at: datetime
    updated_at: datetime
    created_by: str | None
    updated_by: str | None


class RuntimeStatePage(BaseModel):
    items: list[RuntimeStateItem]
    limit: int
    next_cursor: int | None
    has_more: bool


class ErrorDetail(BaseModel):
    code: str
    message: str
    details: Any = None


class ErrorResponse(BaseModel):
    error: ErrorDetail
