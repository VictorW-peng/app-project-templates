"""认证 HTTP schema。"""

from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from typing_extensions import Annotated


Username = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]
DisplayName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=128)]


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: Username
    password: str = Field(min_length=8, max_length=256)


class PermissionUser(BaseModel):
    id: int
    username: str
    display_name: str
    status: int
    dept_id: int | None = None
    dept_name: str | None = None
    roles: list[str]
    permissions: list[str]


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "Bearer"
    expires_in: int
    captcha_required: bool = False
    user: PermissionUser


class AuthSessionResponse(BaseModel):
    user: PermissionUser


class CaptchaResponse(BaseModel):
    captcha_required: bool = False


class PasswordChangeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    old_password: str = Field(min_length=8, max_length=256)
    new_password: str = Field(min_length=8, max_length=256)
