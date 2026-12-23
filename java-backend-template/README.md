# java-backend-template

Spring Boot 4 应用后端模板：基于 RuoYi 3.9.2 分层裁剪的认证基座，加 `platform-business` 业务承载模块。Windows 原生操作见 [Windows 脚本](windows/README.md)，Linux 使用本目录 `.sh`。

- **定位**：认证 + 业务后端。实现[认证契约](../standards/auth-contract.md)的 `/api/auth/*` 五端点：`GET /auth/captcha`、`POST /auth/login`、`GET /auth/me`、`POST /auth/logout`、`PUT /auth/password`；认证错误统一 `{ "error": { "code", "message", "details" } }`。不含管理后台界面、注册或刷新令牌。
- **模块**：`platform-common`（公共类型）、`platform-core`（安全/验证码/缓存/数据源基础设施）、`platform-system`（用户、角色、菜单权限与登录日志持久化）、`platform-server`（启动聚合与认证 Controller）、`platform-business`（自定义业务）。
- **运行**：PostgreSQL 主库；缓存可选 Redis 或数据库缓存，Oracle 可选扩展；context-path 固定 `/api`，端口 15011（`SERVER_PORT` 可覆盖）。
- **工具链**：JDK 17.0.20、Maven 3.9.16。
- **脚本**（本目录执行）：`bash ./install.sh` 安装依赖、`bash ./build.sh` 打包、`bash ./verify.sh` 完整验证、`bash ./start.sh local|test` / `bash ./restart.sh local|test` / `bash ./stop.sh` 启停、`bash ./clean.sh` 清理；Windows 使用 `./windows/` 同名入口。
- **文档入口**：[docs/README.md](docs/README.md)，含开发约定、接口与错误码、运维专题、DBA 输入、[当前状态](docs/STATUS.md)、[能力选配](docs/feature-selection.md)与[使用与派生指南](docs/project-guide.md)。

自定义业务统一进入 `platform-business` 开发；运行配置与生产部署由对应交付项目管理。