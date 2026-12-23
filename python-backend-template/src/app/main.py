"""ASGI 入口模块。

uvicorn 通过 `app.main:app` 找到这里的模块级 `app` 对象来启动服务。
本地启动请使用 bash service.sh run local。
"""
from app.bootstrap.init_app import create_app

app = create_app()
