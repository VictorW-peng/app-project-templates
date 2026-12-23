"""与 HTTP 和数据库驱动解耦的应用错误。"""

from typing import Any


class ApplicationError(Exception):
    """可安全返回给调用方的预期应用错误。"""

    code = "application_error"

    def __init__(self, message: str, *, details: Any = None) -> None:
        super().__init__(message)
        self.message = message
        self.details = details


class InvalidRequestError(ApplicationError):
    code = "invalid_request"


class ResourceNotFoundError(ApplicationError):
    code = "resource_not_found"


class ResourceAlreadyExistsError(ApplicationError):
    code = "resource_already_exists"


class ResourceVersionConflictError(ApplicationError):
    code = "resource_version_conflict"


class AuthenticationError(ApplicationError):
    code = "unauthenticated"


class InvalidCredentialsError(ApplicationError):
    code = "invalid_credentials"


class PermissionDeniedError(ApplicationError):
    code = "permission_denied"
