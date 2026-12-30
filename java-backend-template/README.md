# java-backend-template

Spring Boot 4 应用后端模板：基于 RuoYi 3.9.2 分层裁剪的认证基座，加 `app-business` 业务承载模块。Linux 使用 `bash service.sh`，Windows 使用 `./service.ps1`，详见 [Windows 说明](scripts/windows/README.md)。

- **定位**：认证 + 业务后端。实现[认证契约](../standards/auth-contract.md)的 `/api/auth/*` 四端点，包括 `POST /auth/login`、`GET /auth/me`、`POST /auth/logout`、`PUT /auth/password`；认证错误统一 `{ "error": { "code", "message", "details" } }`。另含应用成员、角色授权及只读工装台账，见[本地应用设计](docs/designs/foundation-local.md)。不含管理后台界面、注册或刷新令牌。
- **模块**：`app-common`（公共类型）、`app-core`（安全/缓存/数据源基础设施）、`app-system`（用户、角色、菜单权限与登录日志持久化）、`app-server`（启动聚合与认证 Controller）、`app-business`（自定义业务）。
- **运行**：PostgreSQL 主库；缓存可选 Redis 或数据库缓存，Oracle 可选扩展；context-path 固定 `/api`，端口 15011（`SERVER_PORT` 可覆盖）。
- **工具链**：JDK 17、Maven 3.9.x；构建镜像钉 17.0.20 / 3.9.16。
- **本地构建**　依次运行 `bash service.sh install`、`bash service.sh verify` 和 `bash service.sh build production`。也可直接执行 `docker build -t java-backend-template:local .`，镜像从源码编译。
- **文档入口**：[docs/README.md](docs/README.md)，含开发约定、接口与错误码、运维专题、DBA 输入、[当前状态](docs/STATUS.md)、[能力选配](docs/feature-selection.md)与[使用与派生指南](docs/project-guide.md)。

自定义业务统一进入 `app-business` 开发；启动前注入获准的数据库、缓存和认证配置，详见[首次启动与数据库交付](docs/startup.md)、[运行说明](docs/operations/runtime.md)与[正式交付](docs/delivery.md)。

## 独立源码首次运行

在组件目录执行 `./service.ps1 setup local`（Windows）或 `bash service.sh setup local`（Linux）。省略环境时默认 `local`。本机向导需要 Git、Python 3.13 和本工程原有工具链。Windows 从 PATH 查找 `python`，Linux 优先使用 `python3.13`，再尝试 `python3`。

准备 IDE 时只需执行 `setup`。它按 `startup.json` 补齐私有文件 `.env.local`、`.env.test`、`.env.production` 并安装依赖，不连接数据库或启动服务。保留已有配置，仅为本地环境交互补值。非交互缺项时按提示补齐再重试。不要提交私有文件，也不要向向导传入首管或迁移凭据。

拉取模板新提交后可执行 `./service.ps1 update local` 或 `bash service.sh update local`。它按 `startup.json` 安全补齐三套私有文件的新增默认值与按环境注释槽位（保留原注释、显式值、空值、自定义键、过期项和口令，不把进程值落盘，旧键按名称提示，禁止键/重复/冲突/Git 不安全写前拒绝），并通过既有 `install` 入口仅在 Maven 输入变化时重装，保留快速 JAR 复用，不连库、不起服、不 `git pull`、不升级依赖；已初始化项目执行 `update` 不会导致下次启动重跑首次 `prepare`。

也可直接执行 `start local`（后台）或 `run local`（前台）。独立 Git 检出缺少任一环境文件或存在 `.startup/setup-local.pending` 时会自动继续初始化；已有三套文件且无待完成标记时仅做安全补齐与校验，不重装依赖也不重跑首次 `prepare`。失败后修正问题，重试原命令。已装配的项目使用根入口。设置了 `APP_ENV_FILE` 时沿用外部配置，不能执行 `setup` 或 `update`。测试、生产及 `restart` 不触发向导。

首次启动会调用已有的 `prepare local`。请先取得获准的开发专库和应用账号，按[首次启动说明](docs/startup.md)核对目标并完成首管开通。一次性文件只能交给指定的受控命令，完成后移除对应环境变量。
