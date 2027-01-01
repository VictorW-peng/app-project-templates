# java-backend-template

Spring Boot 4 应用后端模板，由分层裁剪的认证基座与 `app-business` 业务承载模块组成。支持 Linux（`bash service.sh`）与 Windows 原生（`./service.ps1`，详见 [Windows 说明](scripts/windows/README.md)）双端一致的开发与构建流程。

## 工程定位与模块结构

- **核心定位**：认证 + 业务应用后端。实现 [应用认证契约](../standards/auth-contract.md) 定义的 `/api/auth/*` 四端点（`POST /api/auth/login`、`GET /api/auth/me`、`POST /api/auth/logout`、`PUT /api/auth/password`，认证错误统一 `{ "error": { "code", "message", "details" } }`），内置应用成员管理、角色授权、只读产线工装台账与受控 Flyway 数据库迁移（见[基础操作与权限矩阵](docs/api.md#基础操作与权限矩阵)）。不自带管理后台前端、自助注册或刷新令牌。
- **多模块结构**：
  - `app-common`：无业务语义的公共类型与通用工具；
  - `app-core`：安全认证、缓存、数据源与全局异常处理基础设施；
  - `app-system`：用户、角色、菜单权限与审计日志持久化；
  - `app-server`：应用启动聚合类与认证/成员/角色 Controller；
  - `app-business`：所有自定义业务的统一开发承载模块。
- **运行基线**：JDK 17、Maven 3.9.x（构建镜像固定 `17.0.20` / `3.9.16`）；主库 PostgreSQL，缓存支持 PostgreSQL 数据库缓存（`local` 默认）或 Redis（`test`/`production` 默认），Oracle 为可选扩展数据源；`context-path` 固定 `/api`，默认端口 `15011`（可通过 `SERVER_PORT` 覆盖）。

## 独立源码首次运行

本机需提前安装 Git、Python 3.13、JDK 17 与 Maven 3.9.x。在当前工程根目录执行：

- **准备配置与依赖**：运行 `./service.ps1 setup local`（Windows）或 `bash service.sh setup local`（Linux）。命令会依据 `startup.json` 生成被 Git 忽略的 `.env.local`、`.env.test`、`.env.production` 并安装依赖，保留已有配置，不连接数据库或启动服务。
- **拉取更新后同步环境**：运行 `./service.ps1 update local` 或 `bash service.sh update local`。命令会按 `startup.json` 补齐新增默认配置项与注释槽位（不覆盖手工值），并在 Maven 输入变化时自动更新依赖与 JAR，不连接数据库、不启动服务，也不会触发已初始化项目的首次 `prepare`。
- **首次准备**：先取得获准的 PostgreSQL 开发专库和应用账号。独立 Git 源码未指定 `APP_ENV_FILE` 时，`start local`（后台）或 `run local`（前台）进入本地向导。三套私有文件缺任一份，或存在 `.startup/setup-local.pending` 标记时，向导会调用 `prepare local`。文件齐全且无标记时跳过此步，未核准的专库请先按[首次启动说明](docs/startup.md)显式执行 `prepare local`，确认归属、迁移和首管。

> 若当前处于初始化器装配的多组件项目，请使用业务仓库根目录的 `scripts/dev.ps1` / `scripts/dev.sh`。当显式设置了 `APP_ENV_FILE` 时，脚本沿用外部配置文件，不再执行 `setup` 或 `update`。私有环境文件与一次性首管文件不得提交到 Git。

## 日常命令与容器构建

| 操作 | Linux | Windows |
| --- | --- | --- |
| 安装依赖与首次打包 | `bash service.sh install` | `./service.ps1 install` |
| 完整校验与测试 | `bash service.sh verify` | `./service.ps1 verify` |
| 受控数据库准备 | `bash service.sh prepare local` | `./service.ps1 prepare local` |
| 前台运行 / 后台启动 | `bash service.sh run local` / `start local` | `./service.ps1 run local` / `start local` |
| 状态查看 / 停止服务 | `bash service.sh status` / `stop` | `./service.ps1 status` / `stop` |
| 生产打包 | `bash service.sh build production` | `./service.ps1 build production` |

无需在宿主机预编译 JAR，可直接从当前源码构建容器镜像：

```bash
docker build -t java-backend-template:local .
```

源码 `compose.yaml` 使用 `production`。注入数据库连接、HTTPS 网页来源 `AUTH_WEB_ORIGINS`、`TOKEN_SECRET` 和所选缓存的配置。受控 PostgreSQL 需通过 `DATABASE_TARGET_DIR` 只读挂载已绑定的 `production.json` 所在目录，提前完成版本校验和首管开通。离线 `check` 不能代替数据库校验。满足条件后可运行 `docker compose up -d --build`。

## 文档导航

完整专题入口见 [docs/README.md](docs/README.md)，覆盖开发约定、接口与错误码、数据源/缓存/可观测性运维、DBA 输入、[首次启动与数据库交付](docs/startup.md)、[运行说明](docs/operations/runtime.md)、[正式交付](docs/delivery.md)、[当前状态](docs/STATUS.md)、[能力选配](docs/feature-selection.md)与[使用与派生指南](docs/project-guide.md)。自定义业务统一在 `app-business` 中开发。
