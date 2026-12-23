# Java 工程协作规则

Windows 原生安装、启停、验证、构建和清理分别使用 [前端 Windows 入口](frontend/windows/README.md) 和 [后端 Windows 入口](backend/windows/README.md)；Linux 沿用下文 `.sh`。两套入口保持同一工具链基线，依赖与进程记录按操作系统分开。

本文件保留本套 Java 专项约定；维护仓库内同时遵循上级规则，复制为独立项目后作为本项目根契约。文内完整工程路径以维护仓库根为基准，独立项目按本套根目录理解。开发入口见 [Java 文档](docs/README.md)。

## 完整版通用规则

本项目是独立的 React + RuoYi Java 管理后台源码，技术事实是：React 前端、RuoYi 3.9.2 Java 后端、PostgreSQL、Redis、原生 MyBatis XML + PageHelper。不要把它改回 FastAPI、MySQL 或 MyBatis-Plus，也不要恢复代码生成器、Quartz、服务器监控、缓存监控和在线用户模块。

## 开始前

- 首次使用框架建立项目时，先问用户要做独立管理系统，还是做嵌入其他系统的页面，并把明确选择记录到 [`项目能力选配`](docs/feature-selection.md)。选择嵌入页面时，继续确认宿主系统、嵌入方式、登录与权限归属、页面和 API 路径，再决定保留或调整哪些框架能力；不得仅因选择嵌入就自行删除认证、管理模块或改变发布结构。未答复时记为“待选择”，不按当前完整版界面推断用户决定。
- 首次使用框架创建项目、初始化选配，或需求涉及能力增删时，先阅读 [`项目能力选配`](docs/feature-selection.md)，向用户集中说明相关选项、用途和成本，再记录用户明确选择。已有选择直接复用，只询问新增或冲突项；普通问答、无关修复和日常启停不重复询问。未答复的项目保持“待选择”，不把推荐值或当前代码状态当作用户决定；继续不依赖该决定的工作。选配记录不等于已实现，必须分别记录配置/裁剪落实情况和实际验证。部署、发布、数据库变更仍按原操作规则执行。
- 后端开发先阅读 `java-react-template/docs/development.md`、[后端开发约定](backend/docs/development.md)、目标目录 README 和最近的 `AGENTS.md`；接口细则见[接口与错误码](backend/docs/api.md)，前端按目标目录规则读取。
- 若目录已初始化 Git，先运行 `git status --short` 并保留已有改动。
- 先搜索现有控制器、Mapper、React 模块、权限码和测试，再修改。
- 环境为 `local`、`test`、`production`；后端 context-path 固定为 `/api`，浏览器 API 前缀由前端 `PUBLIC_PATH` 派生，代理移除应用根前缀。三份标准 .env 文件可提交，私有值经进程环境或忽略的同环境覆盖文件提供。
- 派生项目先阅读 [`项目使用与派生指南`](docs/project-guide.md)，记录来源提交、能力选择和验收结果。项目身份在 `java-react-template/frontend/project.json` 维护；产品版本、框架基线和第三方版本分别管理，禁止全仓文本替换。

## 源码边界

- `java-react-template/frontend/` 是 React 源码，`dist/`、`node_modules/`、测试报告和 `.runtime/` 是生成物。
- `java-react-template/backend/` 是 Maven 多模块源码，`target/` 和 `.runtime/` 是生成物。
- 后端工具链基线为 JDK 17.0.20 与 Maven 3.9.16；脚本默认使用 `java-react-template/backend/.mvn/maven-settings.xml` 中的官方 Maven Central 源和当前用户的 `.m2/repository`，不绑定特定服务器或用户名。升级前须在维护者指定的隔离 Linux 验证环境完成安装、构建、测试和启停验证，并同步 README 与依赖缓存。支持平台与未验证边界见 docs/project-guide.md。
- 数据库结构和种子仅位于 `java-react-template/backend/docs/database/`，由 DBA 执行；应用和工程脚本不得建库、建表、迁移、写种子或修复数据。
- 外部部署、Docker、代理和服务器运行目录不属于本仓库，除非用户明确扩展范围。

## 修改规则

- 后端保持 RuoYi 的 Controller -> Service -> Mapper 结构及 Spring Security 权限注解。
- PostgreSQL Mapper 禁止引入 `IFNULL`、`FIND_IN_SET`、`DATE_FORMAT`、`INSERT IGNORE`、反引号等 MySQL 专用语法。
- 平台主库保持 PostgreSQL；已支持可选 Oracle 扩展数据源。Oracle 业务使用独立 Mapper/XML 和 `@DataSource(DataSourceType.ORACLE)`，遵循 `java-react-template/backend/docs/operations/datasources.md`，不得将平台表路由到 Oracle 或在本地事务内跨库。
- 前端必须通过 runtime `apiClient` 调接口，并使用 `platform-client.ts` 解析统一响应；页面不得直接调用 `fetch`。
- 菜单可见性、按钮操作和后端注解使用同一个 RuoYi 权限码。
- 新接口以 Springdoc OpenAPI 为事实源；同步命令使用 `OPENAPI_SOURCE`，不再依赖 Python。
- 新业务接口必须使用 Request DTO、Response VO 和显式 Assembler；业务异常实现稳定 `errorCode`，规则见 `java-react-template/backend/docs/api.md`。
- 新 HTTP 客户端传播 `X-Request-ID`；健康检查、Prometheus、结构化日志和容量配置遵循 `java-react-template/backend/docs/operations/observability.md`。
- 不得随意修改框架基线、依赖版本、锁文件、构建脚本、启停脚本、发布脚本或环境模板中的既有变量语义。框架基线包括但不限于 RuoYi、Spring Boot、Java/Maven 工具链、Maven 插件、React、Vite、Ant Design、Node/npm/Corepack、Python/uv、数据库驱动和分页/缓存等基础组件版本。只有当前任务明确要求、现有版本/脚本已被验证为问题根因，或新增功能确实必须调整时，才可最小范围修改；修改前说明原因和影响，修改后同步相关文档并完成对应验证。
- 不提交真实数据库密码、Redis 密码、Token secret、账号或种子密码。
- 所有 `.env`、`.env.<env>` 和环境变量模板必须按运行、数据库、缓存、认证、日志、容量等主题使用中文标题和空行分段；每个配置项还必须在紧邻上一行添加中文备注，至少说明用途。涉及时间、容量或数量时写明单位和默认策略，涉及密码、Token、密钥或连接凭据时标明敏感级别与注入要求。新增、删除或重命名变量时同步更新对应环境模板和配置文档。

## 业务二开规则

- 已按用户要求预建 business 业务模块，Maven 名称为 `platform-business`，根包为 `com.platform.business`。后续自定义业务直接在此按领域开发；修改前读取 `java-react-template/backend/platform-business/AGENTS.md` 和 README，不重复创建业务承载模块。
- 普通业务功能统一进入 `platform-business`，不要按每张表或每个 CRUD 拆 Maven 模块。只有领域边界、依赖和发布职责已经独立时，才可再拆成 `platform-order`、`platform-customer` 等领域模块。
- `platform-system` 只维护用户、角色、部门、菜单、字典和日志等平台能力，不得把具体业务代码写入其中；`platform-core` 与 `platform-common` 也不得承载业务语义。
- 自定义业务的 Controller、Request DTO、Response VO、Assembler、Domain、Service、Mapper 和领域错误码全部放在 `platform-business/src/main/java/com/platform/business/<domain>/`，Controller 使用同领域 `controller/` 子包；对应业务测试也放在 business。Mapper XML 放在 `platform-business/src/main/resources/mapper/business/<domain>/`。server 只负责启动聚合及已有平台接口，不再承载自定义业务 Controller。
- 依赖方向保持 `platform-server -> platform-business -> platform-common`；确需读取平台用户、部门等模型时，`platform-business` 才依赖 `platform-system`，不得反向依赖 `platform-server`。
- 业务 API 默认使用 `/business/<resource>`，权限码使用 `business:<resource>:<action>`；菜单、按钮和 `@PreAuthorize` 必须使用同一个权限码。
- 前端业务放在 `java-react-template/frontend/src/modules/<feature>/`，通过 runtime `apiClient` 接入，不得复制平台认证、权限、字典或日志基础设施。
- 新增或拆分业务模块前，完整阅读 [`业务模块二开标准`](backend/docs/development.md)，并按其中的 Maven 接线、数据库边界、跨层顺序和验收清单执行。
- 新增或修改 Controller/API 前，完整阅读 [`后端接口开发标准`](backend/docs/api.md)；必须明确接口属于匿名、仅登录或权限控制中的哪一级，并同步响应、校验、事务、日志和数据权限设计。
- 每个正式业务功能编码前必须复制并填写 [`后端功能设计模板`](backend/docs/designs/template.md)，至少明确范围、角色、接口权限矩阵、数据模型、事务、并发、缓存、敏感数据、外部依赖、测试和发布回滚；未决项不得由 AI 擅自补成事实。

## 操作规则

- 依赖、构建、启停和清理使用各目录脚本；后端 `bash ./start.sh local` 或 `bash ./start.sh test` 是日常 Maven `spring-boot:run` 热启动，不要求已打 jar；后端人工服务启停只用 `bash ./start.sh local` 或 `bash ./start.sh test`、`bash ./restart.sh local` 或 `bash ./restart.sh test` 和 `bash ./stop.sh`；前端人工开发服务启停只用 `bash ./start.sh local` 或 `bash ./start.sh test`、`bash ./restart.sh local` 或 `bash ./restart.sh test` 和 `bash ./stop.sh`。
- 前端 npm/Corepack 安装源以项目 `.npmrc` 为准，默认官方源 `https://registry.npmjs.org/`；仅在用户明确要求时调整该配置，安装脚本不接受继承的 registry 环境变量覆盖。不得为换源重建锁文件或升级依赖。
- 不直接杀进程，不绕过 PID 身份检查。
- 不连接或修改远程服务器、生产数据库、容器和代理，除非用户明确授权。
- 删除、终止进程、覆盖发布目录或数据库写入前，先核对精确目标、影响和回滚方式。

## 最低验证

- 前端：`npm run lint && npm run lint:styles && npm test && npm run build`。
- 后端：`bash ./verify.sh`；若本机缺少 JDK/Maven，至少完成 POM/XML 解析和 PostgreSQL 语法静态扫描，并明确报告未编译原因。
- 跨层变更：验证权限码、路径、请求体、响应映射和 OpenAPI 快照一致。

完成说明必须列出变更摘要、关键文件、验证结果、未验证项和剩余风险。

- 按用户 2026-10-18 的明确要求，各程序在自己的目录使用 build.sh 构建，不设置仓库根统一发布入口。Java/React、Python/React 前后端分别构建，MCP 独立构建；Java 后端完整验证使用 verify.sh。保留各工程既有产物、模板和依赖交付模式，不恢复根 release 聚合，不要求先提交或工作区干净。真实凭据不提交、不作为交付模板；写入外部发布目录须有明确授权。

跨项目通用要求可查阅 [公共规范库](../standards/README.md)；本项目自己的初始化、框架/业务规范和契约测试仍由本项目维护。
