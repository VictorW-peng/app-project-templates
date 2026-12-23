# java-backend-template 当前状态

更新日期：2026-12-23。

## 当前实现

- 本工程是 Spring Boot 4 应用后端模板：认证基座 + `platform-business` 业务承载模块。2026-12-23 完成后端精简：若依管理面（管理 Controller 与 Assembler、config/dict/notice/post/operlog/useronline/dept 领域、POI/Excel、oshi、yauaa）移出脚手架；完整管理后台基线保留在 Git 历史（commit 3e999a3 之前），需要时从历史回取，不在模板内恢复。
- 认证接口实现[认证契约](../../standards/auth-contract.md) v1 的五端点：`GET /api/auth/captcha`、`POST /api/auth/login`、`GET /api/auth/me`、`POST /api/auth/logout`、`PUT /api/auth/password`，认证错误统一 `{ "error": { "code", "message", "details" } }`；加上 `/api/actuator` 健康与指标系列（health/liveness/readiness/info/metrics/prometheus）与开发期 Springdoc，对外端点约 10 个。无注册、无刷新令牌、无管理界面。
- 模块布局：`platform-common`、`platform-core`（安全、验证码、缓存、数据源基础设施）、`platform-system`（认证支撑的用户/角色/菜单权限/登录日志持久化）、`platform-server`（启动聚合与认证 Controller）、`platform-business`（自定义业务）。context-path `/api`，端口 15011。
- 工具链基线 JDK 17.0.20、Maven 3.9.16；`.env.local`、`.env.test`、`.env.production` 只含可提交默认值并逐项中文备注；缓存默认 Redis，可选 PostgreSQL 数据库缓存；Oracle 可选扩展默认关闭。
- 工程已由旧全栈模板的后端目录调整为仓库根独立的 java-backend-template：README、AGENTS 与 docs 改写为纯后端契约，旧名与前端引用清理完毕；能力选配与派生指南见 docs/。

## 最近验证

- 2026-12-23：`mvn clean test` exit 0，49 tests / 0 failures / 0 errors / 6 skipped，其中 `AuthControllerContractTest` 覆盖 9 项认证契约测试；跳过项为依赖真实 Redis/PostgreSQL 的缓存与数据库集成测试。注意：本机实际工具链为 Maven 3.9.9 / JDK 17.0.12，非基线版本（17.0.20 / 3.9.16），该结果不等于基线工具链下的 `verify.sh` 验收。
- 同日完成目录改名适配：旧名引用在本工程与 java-service-template 内全部清零；docs/ 相对链接逐条核对；POM 与脚本改动做语法解析检查，未重复完整业务构建。
- POM `<name>`/`finalName` 与 `spring.application.name` 调整为 `java-backend-template` 后，`.runtime/pom.sha256` 与新 POM 不一致，重跑 `bash ./install.sh` 刷新后 `build.sh` 才能继续使用。
- 真实 PostgreSQL/Redis/Oracle 连接、启停与部署验收仍需目标环境记录；静态检查与单元测试不能替代目标验收。

## 待办与边界

- 基线工具链（JDK 17.0.20、Maven 3.9.16）下的完整 `verify.sh` 与 Windows 入口验证待执行。
- 真实数据库/缓存联调、权限种子与目标部署验收待目标环境执行。
- application.yml 中 `platform.name` 仍为历史展示名 “Java React Template”，属品牌遗留；不影响构建与测试，待后续维护任务决定是否调整。