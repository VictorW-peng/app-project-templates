# Java 后端工程协作规则

Windows 原生使用 `./service.ps1`，先读 [Windows 入口](scripts/windows/README.md)。Linux 使用 `bash service.sh`，两者遵守同一工具链基线，依赖与进程记录按操作系统独立维护。

本文件是本工程的后端协作契约；在模板维护仓内同时遵循仓库根 `AGENTS.md`，派生为独立项目后作为项目根契约。开发入口见 [后端文档](docs/README.md)。

## 技术事实

本项目是 Spring Boot 4 应用后端模板，由分层裁剪的认证基座和 `app-business` 业务承载模块组成。技术基线为 JDK 17、Maven 3.9.x（构建镜像固定 `17.0.20` / `3.9.16`）、PostgreSQL、原生 MyBatis XML + PageHelper；缓存支持 PostgreSQL 数据库缓存（`local` 默认）或 Redis（`test`/`production` 默认），Oracle 为可选扩展数据源。

认证接口实现 [认证契约](../standards/auth-contract.md) 定义的 `/api/auth/*` 四个端点（登录、当前用户、退出、改密），认证错误统一为 `{ "error": { "code", "message", "details" } }`。除这四个端点外，认证基座仅开放应用成员、角色授权及其必要选项接口，并严格校验操作权限、目标成员与可分配范围。不提供自助注册、刷新令牌或管理后台界面，也不引入通用管理 CRUD、代码生成器、Quartz、Excel 导入导出、设备识别、MySQL 或 MyBatis-Plus。

## 开始前

- 若目录已初始化 Git，先运行 `git status --short` 并保留已有改动。
- 修改前先搜索现有 Controller、Service、Mapper/XML、权限码和测试；开发约定见 [开发指南](docs/development.md)，接口与错误码见 [接口规范](docs/api.md)。
- 环境仅允许 `local`、`test`、`production`；`context-path` 固定为 `/api`，默认端口 `15011`。
- 派生项目先阅读[使用与派生指南](docs/project-guide.md)，并按[能力选配](docs/feature-selection.md)记录缓存后端、Oracle、Python 服务等选项与验收结果；产品版本、框架基线和第三方版本分别管理，禁止全仓文本替换。

## 源码边界

- 本工程为 Maven 多模块结构：`app-common`（无业务语义公共类型）、`app-core`（安全、缓存、数据源等基础设施）、`app-system`（认证支撑的用户、角色、菜单权限与审计日志持久化）、`app-server`（启动聚合与认证 Controller）、`app-business`（自定义业务）。`target/` 和 `.runtime/` 为构建与运行产物。
- 工具链要求 JDK 17 与 Maven 3.9.x（构建镜像固定 `17.0.20` / `3.9.16`）；脚本默认使用 `.mvn/maven-settings.xml` 中的阿里云 Maven Central 镜像与当前用户的 `.m2/repository`，不绑定特定服务器或用户名。升级工具链前须在隔离 Linux 环境完成安装、构建、测试和启停验证，并同步更新文档与缓存。
- 禁止自动建库、创建数据库账号、接管无归属旧库或自动修复业务数据。PostgreSQL 主库结构通过受控迁移入口核对归属后，由 Flyway 持锁执行经审核的版本化修订：开发专库确认后默认 `auto`，测试与生产默认 `validate`，独立迁移与显式 `auto` 共用当前环境的应用账号；首管仅通过受控命令单独开通。Oracle 及 [DBA 手工输入](docs/database/README.md) 仍由外部 DBA 管理。安装、构建、离线检查、健康探针、打包与默认测试均不写库。
- 本工程维护 `Dockerfile`、部署模板与交付脚本；外部部署、代理和服务器运行目录须单独授权。

## 修改规则

- 保持 `Controller -> Service -> Mapper` 分层及 Spring Security 权限注解；新业务接口必须使用 Request DTO、Response VO 和显式 Assembler。
- PostgreSQL Mapper 严禁使用 `IFNULL`、`FIND_IN_SET`、`DATE_FORMAT`、`INSERT IGNORE`、反引号等 MySQL 专用语法。
- 基座主库固定 PostgreSQL；可选 Oracle 扩展数据源使用独立 Mapper/XML 与 `@DataSource(DataSourceType.ORACLE)`（见 [多数据源接入](docs/operations/datasources.md)），禁止将基座表路由到 Oracle 或在同一本地事务内跨库。
- 业务接口默认权限码格式为 `business:<resource>:<action>`，与 `@PreAuthorize` 及权限配置保持一致；匿名、仅登录、权限控制三级按 [接口规范](docs/api.md) 明确标注。
- 认证端点的路径、请求响应形状和错误码与 [认证契约](../standards/auth-contract.md) 保持一致；接口变化须同步契约测试和 Springdoc OpenAPI，不引入第二套响应包装。
- 新增 HTTP 客户端须传播 `X-Request-ID`；健康检查、Prometheus 指标、结构化日志与容量配置遵循 [可观测性文档](docs/operations/observability.md)。
- 未经明确要求，不得随意修改框架基线、依赖版本、锁文件、构建/启停脚本或环境变量语义。确因问题根因或新需求必须调整时，应最小范围修改、说明原因与影响，并同步文档与验证。
- 严禁提交真实数据库密码、Redis 密码、`TOKEN_SECRET`、账号或种子密码。
- 所有 `.env*` 模板须按运行、数据库、缓存、认证、日志、容量等主题使用中文标题和空行分段；每个配置项在紧邻上一行添加中文说明（含用途、单位、默认策略及敏感项注入要求），增删改变量时同步环境模板与文档。

## 业务二开规则

- 已预建 `app-business` 业务模块（根包 `com.app.business`）。常规自定义业务统一在此按领域开发，修改前阅读 [business 模块规则](app-business/AGENTS.md) 和该目录 README，不重复创建业务承载模块。
- 不要按每张表或每个 CRUD 拆 Maven 模块；仅当领域边界、依赖与发布职责真正独立时才拆分新模块。
- `app-system` 只维护认证授权所需的成员、角色、菜单权限与审计记录，不承载具体业务；成员与角色授权的 Controller 归属 `app-server`；`app-core` 与 `app-common` 不得承载业务语义。
- 自定义业务的 Controller、Request DTO、Response VO、Assembler、Domain、Service、Mapper 和领域错误码统一放在 `app-business/src/main/java/com/app/business/<domain>/`（Controller 放在同领域 `controller/` 子包），Mapper XML 放在 `app-business/src/main/resources/mapper/business/<domain>/`。`app-server` 仅负责启动聚合与认证接口。
- 模块依赖方向保持 `app-server -> app-business -> app-common`；确需读取基座用户或角色模型时，`app-business` 才可依赖 `app-system`，严禁反向依赖 `app-server`。
- 正式业务编码前先复制并填写 [后端功能设计模板](docs/designs/template.md)，明确范围、角色、接口权限矩阵、数据模型、事务、并发、缓存、敏感数据、外部依赖、测试与回滚方案；未决项不得擅自补成事实。

## 操作规则

- 开发命令按 [文档入口](docs/README.md) 执行。Linux 生产运行使用 `bash service.sh install production`、`bash service.sh check production` 与 `bash service.sh run production`（或 `start production`）；正式发布遵循 [交付流程](docs/delivery.md)。
- 禁止直接杀进程，不得绕过 PID 身份检查。
- 未经明确授权，不连接或修改远程服务器、生产数据库、容器和代理。
- 执行删除、终止进程、覆盖发布目录或数据库写入前，先核对精确目标、影响范围与回滚方式。

## 最低验证

- 完整验证运行 `bash service.sh verify`（Windows 为 `./service.ps1 verify`）；若本机缺少基线 JDK/Maven，至少完成 POM/XML 解析与 PostgreSQL 语法静态扫描，并如实报告未编译原因及本机工具链版本。
- 接口变更须验证认证/权限设计、路径、请求响应形状，以及契约测试与 OpenAPI 一致性。
- 纯文档整理须检查相对链接、锚点、旧路径引用与受影响脚本语法。

完成汇报须列出变更摘要、关键文件、验证结果、未验证项与剩余风险。

跨项目通用要求可查阅 [公共规范库](../standards/README.md)；本项目自己的初始化、框架/业务规范和契约测试仍由本项目维护。

## 项目环境 v2

配置变更须同步维护 `startup.json` 的框架或业务输入、中文 `.env.example` 与回归测试。仓库只提交公开样例，忽略三套私有环境文件、`.startup/` 和运行状态目录。命令与进程须保持同一 `APP_ENV`，外部配置文件仅由本组件进程通过 `APP_ENV_FILE` 指定。配置按“进程显式值 > 选定环境文件 > 声明安全默认值”优先级生效。禁止向构建产物、日志、浏览器和交付包传入私有配置。
