"""SQLAlchemy ORM 基类。所有 ORM 模型继承此类以共享元数据。"""
from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    pass
