# Python Service Template

Linux 入口为 `bash service.sh`，Windows 使用 [PowerShell](scripts/windows/README.md) 的 `.\service.ps1`。

独立 Python 3.13 项目模板，可选择 FastAPI HTTP 服务或 CLI/批处理。无 React、MCP、数据库或平台认证依赖。它与同仓库其他工程独立安装、构建和运行。

- [文档入口](docs/README.md)
- [初始化新项目](docs/initialization.md)
- [能力选择](docs/feature-selection.md)
- [开发规则](AGENTS.md)

## 独立源码首次运行

在组件目录执行 `./service.ps1 setup local`（Windows）或 `bash service.sh setup local`（Linux）。省略环境时默认 `local`。本机向导需要 Git、Python 3.13 和本工程原有工具链。Windows 从 PATH 查找 `python`，Linux 优先使用 `python3.13`，再尝试 `python3`。

准备 IDE 时只需执行 `setup`。它按 `startup.json` 补齐私有文件 `.env.local`、`.env.test`、`.env.production` 并安装依赖，不连接数据库或启动服务。保留已有配置，仅为本地环境交互补值。非交互缺项时按提示补齐再重试。不要提交私有文件，也不要向向导传入首管或迁移凭据。

拉取模板新提交后可执行 `./service.ps1 update local` 或 `bash service.sh update local`。它按 `startup.json` 安全补齐三套私有文件的新增默认值与按环境注释槽位（保留原注释、显式值、空值、自定义键、过期项和口令，不把进程值落盘，旧键按名称提示，禁止键/重复/冲突/Git 不安全写前拒绝），并通过既有 `install` 入口仅在依赖锁变化时重装（保持已有 HTTP/CLI 安装模式），不 `git pull`、不升级依赖、不启动服务。

也可直接执行 `start local`（后台）或 `run local`（前台）。独立 Git 检出缺少任一环境文件或存在 `.startup/setup-local.pending` 时会自动继续初始化；已有三套文件且无待完成标记时仅做安全补齐与校验，不重装依赖。失败后修正问题，重试原命令。已装配的项目使用根入口。设置了 `APP_ENV_FILE` 时沿用外部配置，不能执行 `setup` 或 `update`。测试、生产及 `restart` 不触发向导。

向导默认安装 HTTP 依赖。仅需 CLI 时直接执行 `install cli` 和 `cli local`。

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

配置随 `startup.json` 声明。手动配置可参照 `.env.example`。命令与进程 `APP_ENV` 必须一致。显式进程值优先，其次为组件当前环境文件、声明中的安全默认。生产只读显式指定的 `APP_ENV_FILE` 或纯进程注入。UTF-8 文件使用逐行字面量赋值，保留特殊字符，重复键、未闭合引号和文件内选择器会阻断启动。私有文件不得提交或打包。

本地构建生成 `dist/python-service-template.tar.gz`，包含运行源码、标准配置、Linux 控制器和依赖锁。依赖仍需从受控源安装。镜像构建不需要先生成本地包。

```bash
docker build -t python-service:local .
docker compose up -d --build
docker build --target cli -t python-service:cli .
docker run --rm --network none python-service:cli
```

按标签生成正式交付物请读 [交付说明](docs/delivery.md)。验证范围见 [状态](docs/STATUS.md)。
