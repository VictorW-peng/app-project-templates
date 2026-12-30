# Java 后端工程协作规则

Windows 使用 `./service.ps1`，先读 [Windows 入口](scripts/windows/README.md)。Linux 使用 `bash service.sh`，两者遵守同一工具链基线，依赖与进程记录按操作系统分开维护。

本文件是本工程的后端协作契约；维护仓库内同时遵循上级规则，复制为独立项目后作为本项目根契约。文内工程路径以维护仓库根为基准，独立项目按本项目根目录理解。开发入口见 [后端文档](docs/README.md)。

## 技术事实

本项目是 Spring Boot 4 应用后端模板。RuoYi 3.9.2 分层裁剪为认证基座，加上 `app-business` 业务承载模块。技术基线为 JDK 17、Maven 3.9.x（构建镜像钉 17.0.20 / 3.9.16）、PostgreSQL、原生 MyBatis XML + PageHelper。缓存可选 Redis 或 PostgreSQL 数据库缓存，Oracle 为可选扩展数据源。认证接口实现[认证契约](../standards/auth-contract.md)的 `/api/auth/*` 四个端点（登录、当前用户、退出、改密），认证错误统一为 `{ "error": { "code", "message", "details" } }`。除这四个端点外，认证基座仅开放应用成员、角色授权及其必要选项接口。必须校验操作权限、目标成员和可分配范围。不提供注册、刷新令牌和管理后台界面。不要恢复旧版通用管理 Controller、代码生成器、Quartz、Excel 导入导出、设备识别等管理面能力，也不要改回 MySQL 或 MyBatis-Plus。

## 开始前

- 若目录已初始化 Git，先运行 `git status --short` 并保留已有改动。
- 先搜索现有 Controller、Service、Mapper/XML、权限码和测试，再修改；开发约定见[开发指南](docs/development.md)，接口与错误码见[接口规范](docs/api.md)。
- 环境为 `local`、`test`、`production`；context-path 固定为 `/api`，端口默认 15011。
- 派生项目先阅读[使用与派生指南](docs/project-guide.md)，并按[能力选配](docs/feature-selection.md)记录缓存后端、Oracle、Python 服务等选项与验收结果；产品版本、框架基线和第三方版本分别管理，禁止全仓文本替换。

## 源码边界

- 本工程根是 Maven 多模块源码：`app-common`（公共无业务语义类型）、`app-core`（安全、缓存、数据源等基础设施）、`app-system`（认证支撑的用户、角色、菜单权限与登录日志持久化）、`app-server`（启动聚合与认证 Controller）、`app-business`（自定义业务）。`target/` 和 `.runtime/` 是生成物。
- 后端工具链要求 JDK 17 与 Maven 3.9.x，构建镜像钉 JDK 17.0.20 与 Maven 3.9.16 以保证可复现；脚本默认使用 `.mvn/maven-settings.xml` 中的阿里云 Maven Central 镜像和当前用户的 `.m2/repository`，不绑定特定服务器或用户名。升级前须在维护者指定的隔离 Linux 验证环境完成安装、构建、测试和启停验证，并同步 README 与依赖缓存。
- 禁止自动建库、创建数据库账号、接管无归属旧库或修复业务数据。仅新版项目可在受控入口核对 PostgreSQL 主库归属后用 Flyway 持锁执行获准修订。测试和生产默认 validate，独立迁移与显式 auto 共用当前环境的应用账号，首管仅由受控命令开通。Oracle 和 [既有 DBA 输入](docs/database/README.md) 仍由 DBA 管理。安装、构建、检查、探针、打包和默认测试不写库。
- 本工程维护 Dockerfile、部署模板与交付脚本。外部部署、代理和服务器运行目录仍需单独授权。

## 修改规则

- 保持 Controller -> Service -> Mapper 结构及 Spring Security 权限注解；新业务接口必须使用 Request DTO、Response VO 和显式 Assembler。
- PostgreSQL Mapper 禁止引入 `IFNULL`、`FIND_IN_SET`、`DATE_FORMAT`、`INSERT IGNORE`、反引号等 MySQL 专用语法。
- 基座主库保持 PostgreSQL；可选 Oracle 扩展数据源使用独立 Mapper/XML 和 `@DataSource(DataSourceType.ORACLE)`，遵循[多数据源接入](docs/operations/datasources.md)，不得将基座表路由到 Oracle 或在本地事务内跨库。
- 业务接口默认权限码 `business:<resource>:<action>`，与 `@PreAuthorize` 和 DBA 权限种子一致；匿名、仅登录、权限控制三级按[接口规范](docs/api.md)明确标注。
- 认证端点的路径、请求响应形状、错误码与[认证契约](../standards/auth-contract.md)保持一致；接口变化同步契约测试和 Springdoc OpenAPI，不引入第二套响应包装。
- 新 HTTP 客户端传播 `X-Request-ID`；健康检查、Prometheus、结构化日志和容量配置遵循[可观测性文档](docs/operations/observability.md)。
- 不得随意修改框架基线、依赖版本、锁文件、构建脚本、启停脚本或环境模板中的既有变量语义。框架基线包括 RuoYi 残余分层、Spring Boot、Java/Maven 工具链、Maven 插件、数据库驱动和分页/缓存等基础组件版本。只有当前任务明确要求、现有版本/脚本已被验证为问题根因，或新增功能确实必须调整时，才可最小范围修改；修改前说明原因和影响，修改后同步相关文档并完成对应验证。
- 不提交真实数据库密码、Redis 密码、Token secret、账号或种子密码。
- 所有 `.env`、`.env.<env>` 和环境变量模板必须按运行、数据库、缓存、认证、日志、容量等主题使用中文标题和空行分段；每个配置项在紧邻上一行添加中文备注，至少说明用途；涉及时间、容量或数量时写明单位和默认策略，涉及密码、Token、密钥或连接凭据时标明敏感级别与注入要求。新增、删除或重命名变量时同步对应环境模板和配置文档。

## 业务二开规则

- 已预建 business 业务模块，Maven 名称为 `app-business`，根包为 `com.app.business`。普通自定义业务统一在此按领域开发，修改前阅读 [business 模块规则](app-business/AGENTS.md) 和该目录 README，不重复创建业务承载模块。
- 不要按每张表或每个 CRUD 拆 Maven 模块；只有领域边界、依赖和发布职责已经独立时，才可再拆领域模块。
- `app-system` 只维护认证授权所需的成员、角色、菜单权限及登录与操作审计，不承载具体业务。成员和角色授权的 Controller 属于 `app-server` 的认证基座。`app-core` 与 `app-common` 不得承载业务语义。
- 自定义业务的 Controller、Request DTO、Response VO、Assembler、Domain、Service、Mapper 和领域错误码全部放在 `app-business/src/main/java/com/app/business/<domain>/`，Controller 使用同领域 `controller/` 子包；Mapper XML 放在 `app-business/src/main/resources/mapper/business/<domain>/`。server 只负责启动聚合及认证接口，不承载自定义业务 Controller。
- 依赖方向保持 `app-server -> app-business -> app-common`；确需读取基座用户、角色模型时，`app-business` 才依赖 `app-system`，不得反向依赖 `app-server`。
- 正式业务编码前复制并填写[后端功能设计模板](docs/designs/template.md)，至少明确范围、角色、接口权限矩阵、数据模型、事务、并发、缓存、敏感数据、外部依赖、测试和发布回滚；未决项不得由 AI 擅自补成事实。

## 操作规则

- 开发命令按[文档入口](docs/README.md)执行。Linux 生产使用 `bash service.sh install production`、`bash service.sh check production` 与 `bash service.sh run production` 或 `start production`。正式发布遵循[交付流程](docs/delivery.md)。
- 不直接杀进程，不绕过 PID 身份检查。
- 不连接或修改远程服务器、生产数据库、容器和代理，除非用户明确授权。
- 删除、终止进程、覆盖发布目录或数据库写入前，先核对精确目标、影响和回滚方式。

## 最低验证

- 完整验证运行 `bash service.sh verify`（Windows `./service.ps1 verify`）；若本机缺少基线 JDK/Maven，至少完成 POM/XML 解析和 PostgreSQL 语法静态扫描，并明确报告未编译原因与实际使用的工具链版本。
- 接口变化验证认证/权限设计、路径、请求和响应，以及契约测试与 OpenAPI 一致。
- 纯文档整理检查相对链接、旧路径和受影响脚本语法。

完成说明必须列出变更摘要、关键文件、验证结果、未验证项和剩余风险。

跨项目通用要求可查阅[公共规范库](../standards/README.md)；本项目自己的初始化、框架/业务规范和契约测试仍由本项目维护。

## 项目环境 v2

配置变更同步维护 `startup.json` 的框架或业务输入、中文 `.env.example` 与回归测试。只提交样例，忽略三套私有环境文件、`.startup/` 和运行状态。命令或进程选择 `APP_ENV`，外部文件仅由本组件进程指定 `APP_ENV_FILE`。进程显式值优先，随后为选定文件和声明安全默认。禁止向构建、日志、浏览器和交付包传入私有配置。
