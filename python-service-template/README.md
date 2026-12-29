# Python Service Template

Linux 入口为 `bash service.sh`，Windows 使用 [PowerShell](scripts/windows/README.md) 的 `.\service.ps1`。

独立 Python 3.13 项目模板，可选择 FastAPI HTTP 服务或 CLI/批处理。无 React、MCP、数据库或平台认证依赖。它与同仓库其他工程独立安装、构建和运行。

- [文档入口](docs/README.md)
- [初始化新项目](docs/initialization.md)
- [能力选择](docs/feature-selection.md)
- [开发规则](AGENTS.md)

## 本地开发

以下脚本在 Linux/WSL 的本工程目录执行，需要 Bash、uv、flock、setsid、curl。Python 由 uv 按项目版本选择；Windows 环境单独使用 .venv-windows/。

```bash
bash service.sh install http
bash service.sh verify
bash service.sh start local
bash service.sh stop
bash service.sh build production
```

默认端口 15014。`/health` 返回存活状态；local 提供 `/api/example/greeting?name=Ada`、`/docs` 和 `/openapi.json`，test/production 不注册示例及文档路由。

CLI 模式执行 `bash service.sh install cli`，不安装 FastAPI/Uvicorn；通过 `bash service.sh cli local` 验证配置，不启动 HTTP。CLI 业务在该入口增加子命令；HTTP 生命周期脚本只接受 http 安装模式。verify 在 cli 模式跳过 HTTP 测试，其余检查仍执行。

配置随 `startup.json` 声明。开发可复制 `.env.example` 到 `.env.local`。命令与进程 `APP_ENV` 必须一致。显式进程值优先，其次为组件当前环境文件、声明中的安全默认。生产只读显式指定的 `APP_ENV_FILE` 或纯进程注入。UTF-8 文件使用逐行字面量赋值，保留特殊字符，重复键、未闭合引号和文件内选择器会阻断启动。私有文件不得提交或打包。

本地构建生成 `dist/python-service-template.tar.gz`，包含运行源码、标准配置、Linux 控制器和依赖锁。依赖仍需从受控源安装。镜像构建不需要先生成本地包。

```bash
docker build -t python-service:local .
docker compose up -d --build
docker build --target cli -t python-service:cli .
docker run --rm --network none python-service:cli
```

按标签生成正式交付物请读 [交付说明](docs/delivery.md)。验证范围见 [状态](docs/STATUS.md)。
