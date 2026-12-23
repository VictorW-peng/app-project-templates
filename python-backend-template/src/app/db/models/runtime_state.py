"""符合数据库规范的运行时状态示例表。"""

from datetime import datetime

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Computed,
    DateTime,
    Index,
    SmallInteger,
    String,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class RuntimeState(Base):
    __tablename__ = "t_runtime_state"
    __table_args__ = (
        CheckConstraint("is_deleted IN (0, 1)", name="ck_t_runtime_state_is_deleted"),
        Index(
            "uk_t_runtime_state_component",
            "active_component",
            unique=True,
        ),
        Index(
            "idx_t_runtime_state_status_id",
            "is_deleted",
            "status",
            "id",
        ),
        {"schema": "app", "comment": "运行时组件状态示例表"},
    )

    id: Mapped[int] = mapped_column(
        BigInteger,
        primary_key=True,
        autoincrement=True,
        comment="主键ID",
    )
    component: Mapped[str] = mapped_column(
        String(120),
        nullable=False,
        comment="组件标识",
    )
    active_component: Mapped[str | None] = mapped_column(
        String(120),
        Computed("CASE WHEN is_deleted = 0 THEN component ELSE NULL END"),
        nullable=True,
        comment="未删除记录的组件标识，用于跨数据库唯一约束",
    )
    status: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        comment="组件运行状态",
    )
    version: Mapped[int] = mapped_column(
        BigInteger,
        nullable=False,
        default=0,
        server_default=text("0"),
        comment="乐观锁版本号",
    )
    is_deleted: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
        default=0,
        server_default=text("0"),
        comment="逻辑删除：0-未删除，1-已删除",
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.current_timestamp(),
        comment="创建时间",
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.current_timestamp(),
        onupdate=func.current_timestamp(),
        comment="更新时间",
    )
    created_by: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
        comment="创建人",
    )
    updated_by: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
        comment="更新人",
    )
