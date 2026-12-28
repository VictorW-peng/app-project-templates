# java-backend-template

Spring Boot 4 应用后端模板：基于 RuoYi 3.9.2 分层裁剪的认证基座，加 `app-business` 业务承载模块。Linux 使用 `bash service.sh`，Windows 使用 `./service.ps1`，详见 [Windows 说明](scripts/windows/README.md)。

- **定位**：认证 + 业务后端。实现[认证契约](../standards/auth-contract.md)的 `/api/auth/*` 四端点，包括 `POST /auth/login`、`GET /auth/me`、`POST /auth/logout`、`PUT /auth/password`；认证错误统一 `{ "error": { "code", "message", "details" } }`。另含应用成员、角色授权及只读工装台账，见[本地应用设计](docs/designs/foundation-local.md)。不含管理后台界面、注册或刷新令牌。
- **模块**：`app-common`（公共类型）、`app-core`（安全/缓存/数据源基础设施）、`app-system`（用户、角色、菜单权限与登录日志持久化）、`app-server`（启动聚合与认证 Controller）、`app-business`（自定义业务）。
- **运行**：PostgreSQL 主库；缓存可选 Redis 或数据库缓存，Oracle 可选扩展；context-path 固定 `/api`，端口 15011（`SERVER_PORT` 可覆盖）。
- **工具链**：JDK 17、Maven 3.9.x；构建镜像钉 17.0.20 / 3.9.16。
- **本地构建**　依次运行 `bash service.sh install`、`bash service.sh verify` 和 `bash service.sh build production`。也可直接执行 `docker build -t java-backend-template:local .`，镜像从源码编译。
- **文档入口**：[docs/README.md](docs/README.md)，含开发约定、接口与错误码、运维专题、DBA 输入、[当前状态](docs/STATUS.md)、[能力选配](docs/feature-selection.md)与[使用与派生指南](docs/project-guide.md)。

自定义业务统一进入 `app-business` 开发；启动前注入获准的数据库、缓存和认证配置，详见[首次启动与数据库交付](docs/startup.md)、[运行说明](docs/operations/runtime.md)与[正式交付](docs/delivery.md)。
