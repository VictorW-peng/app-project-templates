# Python Service Template

Windows 原生安装、验证、构建、启停与清理见 [windows/](windows/README.md)，Linux 继续使用原 `.sh`。

独立 Python 3.13 项目模板，可选择 FastAPI HTTP 服务或 CLI/批处理。无 React、MCP、数据库或平台认证依赖。它与同仓库其他工程独立安装、构建和运行。

- [文档入口](docs/README.md)
- [初始化新项目](docs/initialization.md)
- [能力选择](docs/feature-selection.md)
- [开发规则](AGENTS.md)

## 本地开发

以下脚本在 Linux/WSL 的本工程目录执行，需要 Bash、uv、flock、setsid、curl。Python 由 uv 按项目版本选择；Windows/Mac 的原生启停未验证。

```bash
bash ./install.sh http
bash ./verify.sh
bash ./start.sh local
bash ./stop.sh
bash ./build.sh production
```

默认端口 15014。`/health` 返回存活状态；local 提供 `/api/example/greeting?name=Ada`、`/docs` 和 `/openapi.json`，test/production 不注册示例及文档路由。

CLI 模式执行 `bash ./install.sh cli`，不安装 FastAPI/Uvicorn；通过 `PYTHONPATH=src .venv/bin/python -m service_app check-config` 验证配置，不启动 HTTP。CLI 业务在该入口增加子命令；HTTP 生命周期脚本只接受 http 安装模式。verify 在 cli 模式跳过 HTTP 测试，其余检查仍执行。

直接维护可提交的 `.env.local`、`.env.test`、`.env.production`，无需复制配置示例；只支持其中列出的非敏感键，格式为不带引号的 `KEY=value`；进程环境优先。生产配置由服务管理器注入，详见 [运行说明](docs/operations.md)。

`build.sh` 生成 `dist/python-service-template.tar.gz` 和 SHA256SUMS，包含白名单源码、配置示例、锁定依赖和文档，不包含虚拟环境、真实配置或 wheels；它不是离线安装包。运行与验收边界见 [状态](docs/STATUS.md)。

清理使用 `bash ./clean.sh`：仅删除构建产物和检查缓存，保留 `.env`、虚拟环境、运行日志和 PID 诊断；存在 PID 记录时先调用 stop.sh。清理脚本拒绝符号链接和越界目标。
