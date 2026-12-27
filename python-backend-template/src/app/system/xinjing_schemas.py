"""成员页只展示摘要，完整主体仅用于本次精确核对。"""

from datetime import datetime
from typing import Annotated, Literal, Self

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, model_validator
from pydantic.json_schema import SkipJsonSchema

from app.system.schemas import Input, Name, Page, ResourceId, RoleIds
from app.system.xinjing_ticket import SUBJECT_MAX_BYTES, confirmation, subject


Subject = Annotated[
    str,
    Field(
        min_length=1,
        max_length=SUBJECT_MAX_BYTES,
        description=f"预关联主体，应用存储上限 {SUBJECT_MAX_BYTES} 个 UTF-8 字节，禁止 NUL 和首尾空白。",
        json_schema_extra={
            "x-max-utf8-bytes": SUBJECT_MAX_BYTES,
            "pattern": r"^[^\s\u0000](?:[^\u0000]*[^\s\u0000])?(?![\s\S])",
        },
    ),
    AfterValidator(subject),
]


def _choice(first: list[str], second: list[str]) -> dict:
    return {
        "oneOf": [
            {
                "type": "object",
                "required": fields,
                "not": {"anyOf": [{"required": [field]} for field in excluded]},
            }
            for fields, excluded in ((first, second), (second, first))
        ]
    }


class LinkIdentity(Input):
    model_config = ConfigDict(
        json_schema_extra={
            "allOf": [
                _choice(["pending_id", "expected_sub"], ["sub"]),
                _choice(["member_id"], ["display_name", "role_ids"]),
            ]
        }
    )
    pending_id: ResourceId | SkipJsonSchema[None] = None
    expected_sub: Annotated[str, AfterValidator(confirmation)] | SkipJsonSchema[None] = Field(
        default=None, repr=False, description="待授权主体原文，精确比对，不匹配返回 409。"
    )
    sub: Subject | SkipJsonSchema[None] = Field(default=None, repr=False)
    member_id: ResourceId | SkipJsonSchema[None] = None
    display_name: Name | SkipJsonSchema[None] = None
    role_ids: Annotated[RoleIds, Field(min_length=1)] | SkipJsonSchema[None] = None

    @model_validator(mode="after")
    def validate_choices(self) -> Self:
        fields = {"pending_id", "expected_sub"} if self.pending_id else {"sub"}
        fields |= {"member_id"} if self.member_id else {"display_name", "role_ids"}
        if fields != self.model_fields_set or any(getattr(self, field) is None for field in fields):
            raise ValueError("expected one identity and one destination")
        return self


class PendingIdentity(BaseModel):
    id: ResourceId
    subject_hint: str
    first_seen_at: datetime


class PendingPage(Page):
    rows: list[PendingIdentity]


class MemberSource(BaseModel):
    member_id: ResourceId
    source: Literal["local", "xinjing", "both"]
    subject_hint: str | SkipJsonSchema[None] = None


class SourcePage(Page):
    rows: list[MemberSource]
