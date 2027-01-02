"""只信任部署绑定的 RSA 公钥与应用声明。"""

import json
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.rsa import RSAPublicKey

from app.core.config import Settings


SUBJECT_MAX_BYTES = 1024


def _unique(pairs: list[tuple]) -> dict:
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("ambiguous JSON")
    return obj


def confirmation(value: str) -> str:
    """保留核实输入原文，由锁定后的精确比较判定冲突。"""
    if not value.strip() or "\x00" in value:
        raise ValueError("invalid subject")
    return value


def subject(value: str) -> str:
    """应用存储边界，首跳与预关联一致，不修剪或截断。"""
    if (
        not value
        or value != value.strip()
        or "\x00" in value
        or len(value.encode("utf-8")) > SUBJECT_MAX_BYTES
    ):
        raise ValueError("invalid subject")
    return value


@dataclass(frozen=True, repr=False)
class VerifiedTicket:
    subject: str
    jti: str
    expires_at: datetime


class TicketVerifier:
    def __init__(self, settings: Settings):
        self.settings = settings
        try:
            key = serialization.load_pem_public_key(Path(settings.xj_public_key_file).read_bytes())
            if not isinstance(key, RSAPublicKey) or key.key_size < 2048:
                raise ValueError
        except Exception:
            raise ValueError("Expected a configured RSA public key (2048 bits or more)") from None
        self.key = key

    def verify(self, token: str, now: datetime) -> str:
        return self.verify_ticket(token, now).subject

    def verify_ticket(self, token: str, now: datetime) -> VerifiedTicket:
        if len(token) > 8192 or not re.fullmatch(r"[\w-]+\.[\w-]+\.[\w-]+", token, flags=re.ASCII):
            raise ValueError("invalid ticket")
        header, payload, _ = token.split(".")
        meta = json.loads(jwt.utils.base64url_decode(header).decode("utf-8"), object_pairs_hook=_unique)
        if (
            not isinstance(meta, dict)
            or meta.get("alg") != "RS256"
            or meta.get("typ") != "xj-app+jwt"
            or meta.get("kid") != self.settings.xj_kid
            or {"zip", "crit", "b64"}.intersection(meta)
        ):
            raise ValueError("invalid header")
        claims = jwt.decode(
            token,
            self.key,
            algorithms=["RS256"],
            audience=self.settings.xj_audience,
            issuer="xinjing",
            options={
                "require": ["sub", "jti", "iat", "exp", "resource_code"],
                "strict_aud": True,
                # 下方统一用应用 UTC 时钟判断，拒绝隐式类型转换。
                "verify_exp": False,
                "verify_iat": False,
                "verify_nbf": False,
            },
        )
        json.loads(jwt.utils.base64url_decode(payload).decode("utf-8"), object_pairs_hook=_unique)
        jti = claims["jti"]
        if (
            claims["resource_code"] != self.settings.xj_resource_code
            or not isinstance(jti, str)
            or not jti
            or jti != jti.strip()
            or "\x00" in jti
            or len(jti.encode("utf-8")) > 512
            or not isinstance(claims["sub"], str)
            or any(type(claims[k]) is not int for k in ("iat", "exp", "nbf") if k in claims)
            or any(not -(2**63) <= claims[k] < 2**63 for k in ("iat", "exp"))
            or not claims["iat"] <= now.timestamp() < claims["exp"]
            or claims.get("nbf", claims["iat"]) > now.timestamp()
        ):
            raise ValueError("invalid claims")
        return VerifiedTicket(subject(claims["sub"]), jti, datetime.fromtimestamp(claims["exp"], UTC))
