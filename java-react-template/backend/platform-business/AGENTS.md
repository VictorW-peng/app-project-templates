# business 模块协作规则

本文件适用于 `java-react-template/backend/platform-business/`，继承根与 `java-react-template/backend/AGENTS.md`。修改前阅读本目录 [README](README.md) 和 [业务模块二开标准](../docs/development.md)。

- 本模块已创建并完成 Maven 接线，名称 business，artifactId 为 `platform-business`。后续普通自定义业务必须在此按 `com.platform.business.<domain>` 组织，不再为每张表/CRUD 创建模块。
- 自定义业务完整代码均在本模块：Controller 位于 `com.platform.business.<domain>.controller`，与同领域模型、Request DTO、Response VO、显式 Assembler、Service、Mapper、错误码及外部能力适配就近组织；不再向 server 放置业务 Controller。
- 编码前复制并填写 [功能设计模板](../docs/designs/template.md) 到 `java-react-template/backend/docs/designs/<feature>.md`。未明确的字段、数据权限、状态、事务和外部行为不得编造成事实。
- 先搜索同类 Controller/Service/Mapper/XML/测试/权限码；普通业务不得改写平台认证、菜单、权限、字典、日志、响应包装或数据库路由基础设施。
- 平台模块依赖默认只有 `platform-common`；HTTP/OpenAPI 依赖已由本模块声明并继承父工程版本。确需平台能力时说明原因后依赖 `platform-system` 并调用其 Service。禁止依赖 `platform-core`、`platform-server` 或让基础模块反向依赖 business。
- Mapper XML 位于 `src/main/resources/mapper/business/<domain>/`，namespace 与接口一致。复用现有 Mapper、类型别名和资源扫描，不新增全量扫描或启动类。
- 持久化 Service 明确声明数据源：PostgreSQL 使用 `@DataSource(DataSourceType.MASTER)`，Oracle 使用 `ORACLE`；实现类或 public 方法经 Spring 代理调用。事务位于 Service；活跃事务内禁止跨库，细节遵循 [多数据源规范](../docs/operations/datasources.md)。
- PostgreSQL/Oracle 使用各自独立 Mapper/XML，分页复用 PageHelper。数据库结构、索引、菜单种子仅写入 `java-react-template/backend/docs/database/` 供 DBA 审核，应用/测试/脚本不执行 DDL、迁移或种子。
- 错误枚举在领域 `error` 包实现公共 `ErrorCode`；敏感信息不进入错误消息、日志或响应。不得复用 Domain 作为任意可写请求对象。
- 接口默认 `/business/<resource>`，权限码 `business:<resource>:<action>`；前端按钮、菜单与 `@PreAuthorize` 一致，前端业务继续位于 `java-react-template/frontend/src/modules/<feature>/`。
- Controller/权限、Service/Mapper/Assembler 测试均位于本模块 `src/test/java/com/platform/business/<domain>/`。server 仅保留平台通用装配检查，不承载具体业务测试。不要写占位测试或用 H2 代替真实数据库方言验证。
- Controller 只负责请求校验、权限、审计和响应转换，写操作使用 `@Log`；不在 Controller 中实现 SQL、事务或复杂业务，不新增 Security 配置。已有平台安全和异常基础设施在统一应用中生效。
- 使用 backend 根目录脚本进行依赖、验证和启停。本模块不是独立应用，无专属端口、环境文件、启动脚本和连接池。生成物 `target/` 不提交。
- 交付列出关键文件、验证结果、未验证项与风险；业务接口变化同步 Springdoc/OpenAPI 和前端契约。
