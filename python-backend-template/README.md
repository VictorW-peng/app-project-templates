# Python 后端模板

FastAPI 应用后端模板，内置认证基座、分层业务骨架、PostgreSQL/Oracle 数据访问、受控 Alembic 数据库迁移、定时调度与 Prometheus 可观测性。既可搭配前端基座组成完整 Web 应用，也可独立派生为业务后端服务。

> Linux 原生包保留本页和 [数据库启动说明](docs/startup.md)。其余文档链接指向源码仓库。正式包请按包内 `deploy/source/README.md` 执行生产安装、预检和启停。

## 定位与架构

- **认证与业务基座**：实现 [应用认证契约](../standards/auth-contract.md) 定义的 `/api/auth/*` 四端点（`POST /api/auth/login`、`GET /api/auth/me`、`POST /api/auth/logout`、`PUT /api/auth/password`），默认固定 72 小时有效期（不续期）；另含成员与角色管理接口及只读产线工装台账。首次部署按 [首次启动与数据库交付](docs/startup.md) 开通首位管理员，[按需接入助手](docs/guide.md#按需接入助手) 默认关闭。
- **监控与参考端点**：健康检查 `/health/liveness`、`/health/readiness` 与 Prometheus 指标 `/metrics` 不挂 `/api` 前缀；`/api/demo/states` 是可替换的运行时状态演示链路（仅作本地参考）。
- **运行与分层**：默认端口 `15012`（`SERVER_PORT`），环境限定 `local`、`test`、`production`。分层固定为 `API -> AppState -> Repository/Service -> Database`，`src/app/bootstrap/` 是唯一 Composition Root。
- **数据库与规范**：PostgreSQL 主库通过 [受控准备入口](docs/startup.md) 执行经审核的 Alembic 修订；Oracle 及独立手工输入见 [数据库说明](docs/database/README.md)。数据库代码遵循 [PostgreSQL 数据库使用规范 v1.1](../standards/database/postgresql-database-standard-v1.1.md) 与 [PostgreSQL 与 Oracle 数据库兼容标准](docs/standards/database-compatibility-standard.md)。

## 独立源码首次运行

本机需提前安装 Git、Python 3.13 与 uv。在当前工程根目录执行：

- **准备配置与依赖**：运行 `.\service.ps1 setup local`（Windows）或 `bash service.sh setup local`（Linux）。命令会依据 `startup.json` 生成由 Git 忽略的 `.env.local`、`.env.test`、`.env.production` 并安装依赖，保留已有配置，不连接数据库或启动服务。
- **拉取更新后同步环境**：运行 `.\service.ps1 update local` 或 `bash service.sh update local`。命令会按 `startup.json` 补齐新增默认配置项与注释槽位（不覆盖手工值），并在依赖锁变化时自动重装依赖，不连接数据库、不启动服务，也不会导致已初始化项目重跑首次 `prepare`。
- **首次准备**：先取得获准的 PostgreSQL 开发专库和应用账号。独立 Git 源码未指定 `APP_ENV_FILE` 时，`start local`（后台）或 `run local`（前台）进入本地向导。三套私有文件缺任一份，或存在 `.startup/setup-local.pending` 标记时，向导会调用 `prepare local`。文件齐全且无标记时跳过此步，未核准的专库请先按[首次启动说明](docs/startup.md)显式执行 `prepare local`，确认归属、迁移和首管。

> 若当前处于初始化器装配的多组件项目，请从业务仓库根目录使用 `scripts/dev.ps1` / `scripts/dev.sh`。当显式设置了 `APP_ENV_FILE` 时，脚本沿用外部配置文件，不再执行 `setup` 或 `update`。私有环境文件与一次性首管文件严禁提交到 Git。

## 日常命令与容器构建

Windows 原生操作请先阅读 [PowerShell 指南](scripts/windows/README.md)。安装、验证与构建各自独立执行，启动前注入获准使用的数据库配置：

| 操作 | Linux | Windows |
| --- | --- | --- |
| 安装依赖 | `bash service.sh install` | `.\service.ps1 install` |
| 完整验证 | `bash service.sh verify` | `.\service.ps1 verify` |
| 受控数据库准备 | `bash service.sh prepare local` | `.\service.ps1 prepare local` |
| 前台运行 / 后台启动 | `bash service.sh run local` / `start test` | `.\service.ps1 run local` / `start test` |
| 状态查看 / 停止服务 | `bash service.sh status` / `stop` | `.\service.ps1 status` / `stop` |
| 生产构建 | `bash service.sh build production` | `.\service.ps1 build production` |

源码 `compose.yaml` 使用 `production`。注入数据库连接与 HTTPS 的 `AUTH_WEB_ORIGINS`，多实例时除调度主实例外均设 `SCHEDULER_ENABLED=false`。受控 PostgreSQL 需通过 `DATABASE_TARGET_DIR` 只读挂载已绑定的 `production.json` 所在目录，提前完成版本校验和首管开通。离线 `check` 不能代替数据库校验。

可直接从源码构建镜像。容器监听 `0.0.0.0:15012`，默认仅映射宿主回环地址。

```bash
docker build -t python-backend:local .
docker compose --env-file /dev/null up -d --build
```

## 文档导航

使用与配置见 [docs/README.md](docs/README.md) 和 [使用指南](docs/guide.md)，业务开发见 [docs/development.md](docs/development.md)，发布与回退见 [交付说明](docs/delivery.md)，当前状态见 [docs/STATUS.md](docs/STATUS.md)，协作规则见 [AGENTS.md](AGENTS.md)。仅维护或派生模板时阅读 [docs/initialization.md](docs/initialization.md)。
