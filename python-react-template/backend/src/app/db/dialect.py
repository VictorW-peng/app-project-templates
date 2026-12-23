"""受支持数据库方言及驱动错误的集中识别。"""

from typing import Literal

from sqlalchemy.engine import make_url
from sqlalchemy.exc import ArgumentError


DatabaseDialect = Literal["postgresql", "oracle"]

_SUPPORTED_DRIVERS: dict[str, DatabaseDialect] = {
    "postgresql+psycopg": "postgresql",
    "oracle+oracledb": "oracle",
}


def database_dialect(url: str) -> DatabaseDialect:
    """解析并限制数据库 URL，避免隐式切换到未经验证的驱动。"""

    try:
        driver_name = make_url(url).drivername
    except (ArgumentError, TypeError) as exc:
        raise ValueError("DATABASE__URL is not a valid SQLAlchemy URL") from exc
    try:
        return _SUPPORTED_DRIVERS[driver_name]
    except KeyError as exc:
        supported = ", ".join(sorted(_SUPPORTED_DRIVERS))
        raise ValueError(f"DATABASE__URL driver must be one of: {supported}") from exc


def is_unique_violation(error: BaseException) -> bool:
    """识别 psycopg SQLSTATE 23505 与 python-oracledb ORA-00001。"""

    if getattr(error, "sqlstate", getattr(error, "pgcode", None)) == "23505":
        return True

    details = error.args[0] if getattr(error, "args", ()) else None
    oracle_code = getattr(error, "code", None) or getattr(details, "code", None)
    if oracle_code == 1:
        return True

    return "ORA-00001" in str(error)
