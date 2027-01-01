# Python 独立服务模板（python-service-template）

独立 Python 3.13 工程模板，支持按需选择 FastAPI HTTP 服务或纯 CLI / 批处理模式，无前端、MCP、数据库或平台认证依赖，适合旁挂算法、数据处理或工具服务。支持 Linux（`bash service.sh`）与 Windows 原生（`.\service.ps1`，详见 [Windows 说明](scripts/windows/README.md)）双端一致的开发与构建流程。

> 本页中的 Windows 和开发文档链接仅适用于源码仓库。Linux 正式原生包请按包内 `deploy/source/README.md` 安装、预检和运行。

## 定位与运行模式

- **HTTP 模式（默认）**：监听端口 `15014`，提供 `/health` 存活检查；`local` 环境另注册示例路由 `/api/example/greeting?name=Ada`、`/docs` 与 `/openapi.json`（`test` 与 `production` 自动关闭）。
- **CLI 模式** 执行 `install cli` 仅安装核心依赖，不安装 FastAPI/Uvicorn。`cli local` 运行 `check-config` 后退出，不监听端口。自定义业务子命令需在派生服务时添加。CLI 模式的 `verify` 跳过 HTTP 专项测试并执行其余校验。
- **源码结构**：配置校验集中在 `src/service_app/config.py`，HTTP 装配位于 `application.py`，CLI 入口位于 `__main__.py`，业务按领域放在 `modules/<domain>/`。

## 独立源码首次运行

本机需提前安装 Git、Python 3.13 与 uv。在当前工程根目录执行：

- **准备配置与依赖**：运行 `.\service.ps1 setup local`（Windows）或 `bash service.sh setup local`（Linux）。命令会按 `startup.json` 生成被 Git 忽略的 `.env.local`、`.env.test`、`.env.production` 并安装 HTTP 依赖，保留已有配置，不启动服务。若仅需 CLI 模式，可直接执行 `install cli` 与 `cli local`。
- **拉取更新后同步环境**：运行 `.\service.ps1 update local` 或 `bash service.sh update local`。命令会按 `startup.json` 补齐新增默认配置项与注释槽位（不覆盖手工值），并在依赖锁变化时按当前 HTTP/CLI 模式自动重装依赖，不启动服务。
- **直接启动服务**：运行 `start local`（后台）或 `run local`（前台）。如缺少本地私有环境文件或初始化尚未完成，脚本会自动补全配置并校验后启动。

> 若当前处于初始化器装配的多组件项目，请使用业务仓库根目录的 `scripts/dev.ps1` / `scripts/dev.sh`。当显式设置了 `APP_ENV_FILE` 时，脚本沿用外部配置文件，不再执行 `setup` 或 `update`。私有环境文件不得提交到 Git。

## 日常命令与容器构建

| 操作 | Linux | Windows |
| --- | --- | --- |
| 安装 HTTP / CLI 依赖 | `bash service.sh install http` / `install cli` | `.\service.ps1 install http` / `install cli` |
| 完整校验与测试 | `bash service.sh verify` | `.\service.ps1 verify` |
| 启动 HTTP / 执行 CLI | `bash service.sh start local` / `cli local` | `.\service.ps1 start local` / `cli local` |
| 状态查看 / 停止服务 | `bash service.sh status` / `stop` | `.\service.ps1 status` / `stop` |
| 生产打包 | `bash service.sh build production` | `.\service.ps1 build production` |

本地 `build` 生成 `dist/python-service-template.tar.gz`（含源码、标准配置、Linux 控制器与锁文件）。容器镜像无需预先生成本地包，可直接从源码构建 HTTP 或纯 CLI 目标：

```bash
# HTTP 镜像与本地 Compose
docker build -t python-service:local .
docker compose up -d --build

# 独立 CLI 镜像（无端口、无网络依赖检查）
docker build --target cli -t python-service:cli .
docker run --rm --network none python-service:cli
```

## 源码仓库文档导航

- [文档入口](docs/README.md)
- [初始化指南](docs/initialization.md)
- [能力选择](docs/feature-selection.md)
- [开发指南](docs/development.md)
- [运行说明](docs/operations.md)
- [交付说明](docs/delivery.md)
- [工程状态](docs/STATUS.md)
- [开发协作规则](AGENTS.md)
