"""认证凭据和密码处理，不依赖 Web 框架。"""

from __future__ import annotations

import base64
from datetime import datetime, timezone
import hashlib
import hmac
import secrets

from app.core.errors import InvalidRequestError


PASSWORD_SCHEME = "scrypt"
_PASSWORD_MAX_LENGTH = 256
_SCRYPT_N = 2**14
_SCRYPT_R = 8
_SCRYPT_P = 1


def hash_password(password: str) -> str:
    if password_error(password):
        raise InvalidRequestError("invalid password length")
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=_SCRYPT_N,
        r=_SCRYPT_R,
        p=_SCRYPT_P,
        dklen=32,
    )

    def encode(value: bytes) -> str:
        return base64.urlsafe_b64encode(value).decode("ascii").rstrip("=")

    return f"{PASSWORD_SCHEME}${_SCRYPT_N}${_SCRYPT_R}${_SCRYPT_P}${encode(salt)}${encode(digest)}"


def verify_password(password: str, encoded: str) -> bool:
    try:
        scheme, n, r, p, salt_value, digest_value = encoded.split("$", 5)
        if scheme != PASSWORD_SCHEME:
            return False
        salt = _decode(salt_value)
        expected = _decode(digest_value)
        actual = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt,
            n=int(n),
            r=int(r),
            p=int(p),
            dklen=len(expected),
        )
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def create_session_token() -> str:
    return secrets.token_urlsafe(48)


def hash_session_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _decode(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def password_error(password: str) -> str | None:
    """返回可在首管开通时展示的原因，不包含密码原文。"""
    if not isinstance(password, str) or not password.strip():
        return "密码不能为空或只包含空白字符。"
    if len(password) < 8:
        return "密码太短，至少需要 8 个字符。"
    try:
        if len(password) > _PASSWORD_MAX_LENGTH or len(password.encode("utf-8")) > 72:
            return "密码太长，UTF-8 编码后最多 72 字节。"
    except UnicodeEncodeError:
        return "密码包含无法用 UTF-8 编码的字符。"
    return None
