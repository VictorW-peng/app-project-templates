"""ASGI 入口模块。

uvicorn 通过 `app.main:app` 找到这里的模块级 `app` 对象来启动服务。
启动命令: uv run uvicorn app.main:app --reload --app-dir src
"""
from app.bootstrap.init_app import create_app

app = create_app()
