# Python 后端模板

FastAPI 应用后端源码模板，提供认证、业务分层、PostgreSQL/Oracle 数据访问、调度与可观测性的工程基线。既可作为完整 Web 应用中的 Python 后端基座，也可直接复制派生为独立业务系统的后端服务。

## 认证契约

认证接口实现 [应用认证契约](../standards/auth-contract.md)，统一挂在 `/api` 前缀：

| 端点 | 用途 |
| --- | --- |
| `POST /api/auth/login` | 匿名登录，JSON 仅含 `username` 和 `password`。网页设置 HttpOnly Cookie，API 返回 Bearer |
| `GET /api/auth/me` | 复核成员及授权，返回当前用户与剩余秒数 |
| `POST /api/auth/logout` | 撤销本次登录，网页同时清除 Cookie |
| `PUT /api/auth/password` | 校验旧密码并修改当前用户密码 |

独立 React 应用使用同源网页会话。默认固定 72 小时，恢复不续期。另有九项成员和角色管理操作及只读产线工装台账。首次使用由部署方按[首次启动与数据库交付](docs/startup.md)指定首管，配置来源和前端代理后按[使用指南](docs/guide.md)联验。

[助手复核](docs/guide.md#按需接入助手)默认关闭。启用后仍由本后端维护唯一登录，内部服务按原登录和当前权限复核，公开接口不变。

健康检查 `/health/liveness`、`/health/readiness` 与 Prometheus 指标 `/metrics` 不挂业务前缀；`/api/demo/states` 是可替换的运行时状态演示链路，仅作 local 工程参考。

## 运行形态

- 服务端口 15012（`SERVER_PORT`）；环境只有 local、test、production。
- 配置随 `startup.json` 声明。手动配置可参照 `.env.example`。命令与进程 `APP_ENV` 必须一致。显式进程值优先，其次为组件当前环境文件、声明中的安全默认。生产只读显式指定的 `APP_ENV_FILE` 或纯进程注入。UTF-8 文件使用逐行字面量赋值，保留特殊字符，重复键、未闭合引号和文件内选择器会阻断启动。私有文件不得提交或打包。
- 分层固定为 `API -> AppState -> Repository/Service -> Database`，`src/app/bootstrap/` 是唯一 Composition Root。
- 新版 PostgreSQL 专库由[受控准备入口](docs/startup.md)按策略应用已审核修订。Oracle 和既有 DBA 输入见[数据库说明](docs/database/README.md)。
- 数据库代码遵循 [PostgreSQL 数据库使用规范 v1.1](../standards/database/postgresql-database-standard-v1.1.md) 与 [PostgreSQL 与 Oracle 数据库兼容标准](docs/standards/database-compatibility-standard.md)。

## 独立源码首次运行

在组件目录执行 `./service.ps1 setup local`（Windows）或 `bash service.sh setup local`（Linux）。省略环境时默认 `local`。本机向导需要 Git、Python 3.13 和本工程原有工具链。Windows 从 PATH 查找 `python`，Linux 优先使用 `python3.13`，再尝试 `python3`。

准备 IDE 时只需执行 `setup`。它按 `startup.json` 补齐私有文件 `.env.local`、`.env.test`、`.env.production` 并安装依赖，不连接数据库或启动服务。保留已有配置，仅为本地环境交互补值。非交互缺项时按提示补齐再重试。不要提交私有文件，也不要向向导传入首管或迁移凭据。

拉取模板新提交后可执行 `./service.ps1 update local` 或 `bash service.sh update local`。它按 `startup.json` 安全补齐三套私有文件的新增默认值与按环境注释槽位（保留原注释、显式值、空值、自定义键、过期项和口令，不把进程值落盘，旧键按名称提示，禁止键/重复/冲突/Git 不安全写前拒绝），并通过既有 `install` 入口仅在依赖锁变化时重装，不连库、不起服、不 `git pull`、不升级依赖；已初始化项目执行 `update` 不会导致下次启动重跑首次 `prepare`。

也可直接执行 `start local`（后台）或 `run local`（前台）。独立 Git 检出缺少任一环境文件或存在 `.startup/setup-local.pending` 时会自动继续初始化；已有三套文件且无待完成标记时仅做安全补齐与校验，不重装依赖也不重跑首次 `prepare`。失败后修正问题，重试原命令。已装配的项目使用根入口。设置了 `APP_ENV_FILE` 时沿用外部配置，不能执行 `setup` 或 `update`。测试、生产及 `restart` 不触发向导。

首次启动会调用已有的 `prepare local`。请先取得获准的开发专库和应用账号，按[首次启动说明](docs/startup.md)核对目标并完成首管开通。一次性文件只能交给指定的受控命令，完成后移除对应环境变量。

## 安装与运行

Linux 使用 Python 3.13 和 uv，Windows 先读 [PowerShell 指南](scripts/windows/README.md)。安装、验证、构建分别执行，启动前注入获准使用的数据库配置。

| 操作 | Linux | Windows |
| --- | --- | --- |
| 安装依赖 | `bash service.sh install` | `.\service.ps1 install` |
| 前台运行 | `bash service.sh run local` | `.\service.ps1 run local` |
| 启动与停止 | `bash service.sh start test`、`bash service.sh stop` | `.\service.ps1 start test`、`.\service.ps1 stop` |
| 验证 | `bash service.sh verify` | `.\service.ps1 verify` |
| 构建 | `bash service.sh build production` | `.\service.ps1 build production` |

本地镜像执行 `docker build -t python-backend:local .`，不需要预先打包。注入 数据库分字段配置 后使用 `docker compose --env-file /dev/null up -d --build`。容器内监听 0.0.0.0:15012，宿主默认仅映射回环。Linux 原生运行、依赖模式和调度归属见 [使用指南](docs/guide.md)。正式发布与回退见 [交付说明](docs/delivery.md)。

## 文档

架构、配置、HTTP 契约、运行与构建细节见 [docs/README.md](docs/README.md)；业务开发与提示词见 [docs/docs/development.md](docs/docs/development.md)；当前状态见 [docs/docs/STATUS.md](docs/docs/STATUS.md)；协作规则见 [AGENTS.md](AGENTS.md)。仅维护或派生模板时阅读 [docs/docs/template-initialization.md](docs/docs/template-initialization.md)。
