# 后端开发约定

本页定义当前认证基座 + `app-business` 后端的工程开发规范。通用 Java 编码规范引用 [泰山编码规约](../../standards/java/alibaba-java-taishan-coding-standard.md) 与 [Spring Boot 基础规范](../../standards/java/spring-boot-common-development-standard.md)；接口与错误码细则见 [接口与错误码](api.md)，认证端点遵循 [应用认证契约](../../standards/auth-contract.md)。

## 开发顺序

1. 先阅读目标目录的 `AGENTS.md` 与已有同类实现，沿用已确认的能力选配；未明确的字段、权限、状态与外部行为保持待确认。
2. 正式业务开发前，先复制并填写 [功能设计模板](designs/template.md)，保存为 `docs/designs/<feature>.md`，明确数据模型、权限、事务、错误码、测试与回滚方案。
3. 在 `app-business` 对应业务领域中依次实现 DTO/VO、Assembler、Service、Mapper/XML 与 Controller，不生成无真实需求的样板代码。
4. 同步维护受控业务迁移计划（或独立 DBA 输入）、权限配置、Springdoc OpenAPI 与契约测试，并执行与改动范围匹配的验证。

## 模块与依赖

工程 Maven 坐标为 `com.app`，父工程 `app-parent`，唯一启动类 `com.app.AppApplication`。技术基线采用 Spring Boot 4.0.3、Java 17、Spring Security、MyBatis XML、PageHelper、PostgreSQL 及按需启用的 Oracle。

| 职责 | 本项目位置 | 新业务做法 |
| --- | --- | --- |
| 应用启动与聚合 | `app-server` 的 `com.app.AppApplication` | 复用唯一启动类，不新建第二个 `@SpringBootApplication` |
| 认证、安全、数据源、异常、缓存基础设施 | `app-core` | 复用既有 Bean 与配置，不重复定义 `SecurityFilterChain`、全局异常处理或连接池 |
| 认证支撑的用户、角色、菜单权限与审计持久化 | `app-system` | 仅承担认证授权基座职责，不放业务模型 |
| 新业务完整实现 | `app-business` 的 `com.app.business.<domain>` | 同领域组织 Controller、DTO/VO、Assembler、Service、Mapper、错误码与测试 |
| 无业务语义公共类型 | `app-common` | 仅在确有跨领域复用时下沉 |

- **依赖方向**：严格保持 `app-server -> app-business -> app-common`；仅当业务确需读取基座用户或角色模型时，`app-business` 才可依赖 `app-system`。`app-business` 禁止依赖 `app-core` 或 `app-server`，也不得拥有独立启动类、端口、环境文件或连接池。
- **领域包布局**：`app-business` 已在父 POM 与 `app-server` 中完成接线。同领域代码放在 `app-business/src/main/java/com/app/business/<domain>/`（包含 `controller`、`domain/request`、`domain/vo`、`assembler`、`error`、`service`、`mapper`），Mapper XML 放在 `app-business/src/main/resources/mapper/business/<domain>/` 且 `namespace` 与接口全限定名一致，测试跟随领域放置在 `app-business`。
- **既有扫描范围**：已覆盖 `com.app`、`com.app.**.mapper`、`com.app.**.domain` 与 `classpath*:mapper/**/*Mapper.xml`。新增常规业务无需修改启动类、扫描路径、安全链、全局异常处理或父 POM。OpenAPI 是接口契约事实源，接口变更须同步 Springdoc 快照与契约测试。

## Spring Bean 与配置

- Controller、Service 及新增 Bean 统一使用构造器注入；依赖应指向同领域接口或既有基座 Service，不得通过 `ApplicationContext.getBean`、静态容器持有或跨层直调 Mapper 破坏分层。
- 仅为真实业务能力新增 `@Component`、`@Service` 或 `@Configuration`。配置类保持单一职责，条件装配需明确默认状态、缺失依赖时的表现及对应测试，不扩大 `@ComponentScan`。
- 关联配置项使用强类型 `@ConfigurationProperties` 并补充范围与必填校验（可参考 `ExecutorProperties`）。新增环境变量须同步更新 `startup.json`、`.env.example` 与配置文档，遵循中文逐项注释与敏感项注入要求；环境仅限 `local`、`test`、`production`，不新增长期使用的临时 Spring profile。
- 禁止在业务代码中硬编码地址、凭据、超时或容量；配置变更需说明默认值、单位、敏感级别、启动失败条件与兼容性。业务开发不顺带升级框架或依赖版本。

## 请求到数据的链路

1. **Controller**：仅负责路由、访问级别声明、Request DTO 校验、身份上下文读取、审计与 Response VO 组装。业务接口默认使用 `@PreAuthorize`；仅登录与匿名接口按 [接口规范](api.md) 显式标注理由。新代码不沿用字段注入或 Domain 直传。
2. **Assembler**：显式映射允许输入与输出的字段；审计人、状态、组织范围、敏感字段与服务端生成值由可信上下文或 Service 填充，不做反射式全字段拷贝。
3. **Service**：承载业务规则校验、状态流转、数据权限、事务边界与幂等控制，通过 Spring 管理的 Bean public 方法调用。Controller 不写 SQL、不控事务，Mapper 不承载业务逻辑。
4. **Mapper/XML**：接口与 XML `namespace` 一一对应，SQL 严格参数绑定，不拼接客户端任意字段，仅使用目标数据库方言。PostgreSQL 主库与 Oracle 扩展库各自维护独立 Mapper/XML，分页使用 PageHelper。
5. **响应与错误**：业务接口复用 `AjaxResult`、`TableDataInfo`、全局异常处理及稳定 `errorCode`，不引入第二套响应包装或业务专属 `@RestControllerAdvice`。

### 参考样板：认证链路

开发前可优先阅读现有认证链路（实现 [认证契约](../../standards/auth-contract.md)）：

| 关注点 | 现有文件 | 参考要点 |
| --- | --- | --- |
| Controller | `app-server/src/main/java/com/app/web/controller/auth/AuthController.java` | 四端点路由、`@Valid` 校验、统一认证错误与响应装配 |
| 请求与校验 | `app-server/src/main/java/com/app/web/domain/request/auth/LoginRequest.java`、`PasswordChangeRequest.java` | `record` DTO 配 Jakarta Validation，按操作拆分请求体 |
| 认证服务 | `app-core/src/main/java/com/app/core/web/service/SysLoginService.java`、`TokenService.java` | 账号密码认证、按次签发与固定有效期 |
| 持久化 | `app-system/src/main/java/com/app/system/mapper/SysUserMapper.java`、`src/main/resources/mapper/system/SysUserMapper.xml` | PostgreSQL 方言 Mapper/XML 与参数绑定 |
| 契约测试 | `app-server/src/test/java/com/app/web/controller/auth/AuthControllerContractTest.java` | 覆盖成功、401、400、204 等契约响应形状 |

上述代码为基座实现参考，新业务一律放在 `app-business` 对应领域目录并使用构造器注入，按本文规则落实唯一性、事务、缓存一致性、普通角色权限测试及审计要求。

## 事务、并发与外部依赖

- **数据源与事务**：持久化 Service 显式标注 `@DataSource(DataSourceType.MASTER)`，访问 Oracle 时使用独立的 `ORACLE` Service；数据源切换必须在事务获取连接前完成，同一事务禁止跨库（详见 [多数据源接入](operations/datasources.md)）。`@Transactional` 标在具体 Service 实现类的 `public` 方法上并经 Spring 代理调用（避免同类内部自调用失效），捕获异常后不得伪装成功。
- **异步与边界**：长耗时外部 HTTP 调用、文件处理与异步任务不要直接包裹在数据库事务中。异步线程不会自动继承事务、安全上下文或数据源路由，确需传递时应显式设计与测试。`AsyncManager` 仅用于既有轻量异步日志；可靠任务、消息/outbox、工作流与分布式事务需按真实需求独立设计。
- **并发与查询**：通过条件更新、乐观锁版本号或数据库唯一约束处理并发（`@RepeatSubmit` 不能替代业务幂等与唯一约束）。金额采用精确数值并明确币种与舍入，时间明确存储与业务时区。列表查询强制分页与最大页上限、排序字段走白名单，避免 N+1、`SELECT *` 与无索引全表扫描。
- **缓存与外部调用**：缓存须明确命名空间、TTL、容量、序列化、更新失效顺序与故障行为，不缓存敏感凭据或无界集合（详见 [共享缓存](operations/cache.md)）。外部 HTTP 调用统一设置认证、连接/读取超时、退避有限重试与失败映射；`PythonServiceClient` 仅用于兼容 worker 的 `/internal/*`（传播 `X-Internal-Token` 与 `X-Request-ID`）。
- **文件处理**：上传文件校验大小、真实内容类型、扩展名与安全路径，访问按权限控制，公开 profile 目录不存敏感文件；导入导出明确模板、规模上限与失败语义。

## 日志与审计

| 日志类型 | 业务开发使用方式 | 实现与配置位置 |
| --- | --- | --- |
| 授权与示例审计 | 在管理 Service 事务内或只读示例入口调用 `AccessAudit` | `AccessAuditImpl` 同步写 `sys_oper_log`，失败与拒绝走独立事务 |
| 运行与排障日志 | 在所属 Service 或适配器使用 SLF4J `Logger` 参数化记录上下文 | `application.yml` 与各环境 YAML 控制路径和格式，变量见 `.env.example` 与 `startup.json`，规则见 [可观测性文档](operations/observability.md) |
| 登录日志 | 普通业务不直接写入，沿用基座认证链路 | `AccessAudit` 写入登录日志表，与操作审计分离 |

本工程采用白名单审计，严禁记录请求/响应正文、原始异常堆栈、密码或凭据（细则见 [接口规范](api.md#8-操作日志)）。业务日志使用参数化格式（如 `log.info("订单 {} 状态变更为 {}", orderId, status)`），异常在负责处理的边界记录一次即可。本地可读日志位于 `.runtime/service.log`（Windows 为 `.runtime/windows/service.log`），结构化文件位于 `.runtime/logs/java-backend.json.log`，生产路径由环境注入的 `LOG_FILE` 决定。

## 测试与交付

| 改动类型 | 最低验证要求 |
| --- | --- |
| 纯业务规则或 Assembler | 不启动 Spring 的单元测试，覆盖正常、边界与异常分支 |
| Controller、认证或权限 | HTTP / MockMvc 测试，覆盖参数校验、401、403、成功与响应字段（普通角色不能用管理员替代） |
| Bean 装配或条件配置 | 聚焦 Spring 上下文测试，验证启用、关闭与缺失配置时的行为 |
| Mapper、事务或并发 | 目标 PostgreSQL/Oracle 集成测试（不拿 H2 证明目标数据库方言） |
| API 契约 | 核对真实导出的 Springdoc 快照、契约测试以及路径/权限码/字段映射 |

日常完整验证统一执行 `bash service.sh verify`（Windows 为 `./service.ps1 verify`）。缺少本机 JDK/Maven 时，至少执行 POM/XML、SQL 方言与文档契约静态检查，并明确注明未编译与未运行范围。测试方法可参考 [Spring Boot 官方测试文档](https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html)。

交付前逐项核对接口路径、权限码、DTO/VO、错误码、事务、目标 SQL、OpenAPI、配置注释、迁移/DBA 材料、测试与回滚方案；不预先引入多租户、对象存储、消息队列、工作流或集中告警等未需求化的基础设施。
