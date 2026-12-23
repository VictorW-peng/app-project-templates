# 后端开发约定

本页只维护当前 Java 完整版的项目约定。通用 Java 写法引用[泰山编码规约](../../../standards/java/alibaba-java-taishan-coding-standard.md)和[Spring Boot 基础规范](../../../standards/java/spring-boot-common-development-standard.md)；本项目接口细则统一放在[接口与错误码](api.md)。

## 开发顺序

1. 先读取目标目录 AGENTS.md 和已有同类实现，复用能力选择记录；未知字段、权限、状态和外部行为保持待确认。
2. 正式功能先填写[功能设计模板](designs/template.md)，真实设计保存为 `docs/designs/<feature>.md`，明确数据、权限、事务、错误、测试与回滚。
3. 在 platform-business 的真实领域中依次实现 DTO/VO、Assembler、Service、Mapper/XML、Controller；不生成无需求的订单/客户样板。
4. DBA 输入与应用源码分开；同步权限菜单、前端按钮、Springdoc OpenAPI 和前端契约，再执行范围匹配的验证。

## 模块与依赖

Maven 坐标使用 com.platform，父工程 platform-parent，启动类 com.platform.PlatformApplication。技术基线为 RuoYi 3.9.2、Java 17、Spring Boot 4.0.3、Spring Security、MyBatis XML、PageHelper、PostgreSQL 和按需启用的 Oracle。

| 职责 | 本项目位置 | 新业务做法 |
| --- | --- | --- |
| 应用启动与聚合 | `platform-server` 的 `com.platform.PlatformApplication` | 复用唯一启动类，不为业务建第二个 `@SpringBootApplication` |
| 认证、安全、数据源、异常、缓存基础设施 | `platform-core` | 复用既有 Bean 和配置，不复制 SecurityFilterChain、异常处理器或连接池 |
| 用户、角色、部门、菜单、字典、日志 | `platform-system` 与既有平台 Controller | 只维护平台职责，不放具体业务模型 |
| 新业务完整实现 | `platform-business` 的 `com.platform.business.<domain>` | 同领域放 Controller、DTO/VO、Assembler、Service、Mapper、错误码和测试 |
| 公共无业务语义类型 | `platform-common` | 仅在有真实跨领域复用时下沉 |

依赖保持 `platform-server → platform-business → platform-common`，业务确需平台模型时才依赖 `platform-system`。组件扫描由根包 `com.platform` 覆盖；Mapper 扫描、XML 位置和 Springdoc 分组已有配置。新增普通业务不改启动类、扫描路径、全局异常处理、安全配置或父 POM。包、路径及依赖的完整约束见[本页模块约定](#模块与依赖)。本规范仅适用于当前 Java 工程。

platform-business 已完成父 POM 的 modules/dependencyManagement 注册与 server 引用，不再重复接线。业务默认依赖 platform-common；WebMVC、Springdoc 和测试依赖继承父工程/BOM。业务不得依赖 platform-core、platform-server，不拥有独立启动类、端口、环境文件或连接池。确需平台用户/部门模型时才依赖 platform-system。

同领域代码位于 `platform-business/src/main/java/com/platform/business/<domain>/`，包含 controller、domain/request、domain/vo、assembler、error、service、mapper。XML 位于 `src/main/resources/mapper/business/<domain>/`，namespace 与接口全限定名一致；测试跟随该领域放在 business。server 仅保留平台通用装配检查。

现有扫描覆盖 `com.platform`、`com.platform.**.mapper`、`com.platform.**.domain` 和 `classpath*:mapper/**/*Mapper.xml`。新业务不扩大扫描、不另建安全链或全局异常处理。前端模块位于 `frontend/src/modules/<feature>/`，通过 runtime apiClient 接入；OpenAPI 是跨层契约事实源。

## Spring Bean 与配置

- Controller、Service 和其他新 Bean 使用构造器注入；依赖应指向同领域接口或现有平台 Service，不能通过 `ApplicationContext.getBean`、静态持有容器或跨层直接调用 Mapper 规避分层。
- 只为真实业务能力增加 `@Component`、`@Service` 或 `@Configuration`。配置类保持单一职责；条件装配必须说明默认状态、缺失依赖时的行为和测试，不因“方便扫描”扩大 `@ComponentScan`。
- 多个相关配置项使用有类型的 `@ConfigurationProperties`，对范围、必填条件做校验；可参考现有 `ExecutorProperties`。新增环境变量须同步 `local`、`test`、`production` 模板与配置文档，遵守中文逐项备注和秘密注入要求。使用 `local`、`test`、`production` 三套环境，不创建临时 Spring profile 作为长期运行方式。
- 不在业务代码中硬编码地址、凭据、超时、容量；配置变更须说明默认值、单位、敏感级别、启动失败条件和向后兼容影响。框架/插件/依赖版本受根规则约束，业务开发不顺带升级。

## 请求到数据的链路

1. **Controller**：只处理路由、访问级别、Request DTO 校验、身份上下文、操作日志和 Response VO/统一响应。业务默认 `@PreAuthorize`；仅登录与匿名接口按[后端接口开发标准](api.md)明确标注理由。新代码不用已有平台 Controller 的字段注入或 Domain 直传作为模板。
2. **Assembler**：显式映射允许输入与输出的字段。审计人、组织范围、状态、秘密及服务端生成值从可信上下文或 Service 取得；不做反射式全字段复制。
3. **Service**：承载业务校验、状态迁移、权限相关数据范围、事务与幂等。使用 Spring 管理的 Bean，通过 public 方法调用；Controller 不写 SQL、不持有事务，Mapper 不承担业务规则。
4. **Mapper/XML**：Mapper 接口与 XML namespace 一一对应，SQL 参数绑定，不拼接任意客户端字段；只使用目标数据库方言。PostgreSQL 主库、Oracle 扩展库各有独立 Mapper/XML，分页用 PageHelper；数据库结构和种子仅提供 DBA 输入。
5. **响应与错误**：复用 `AjaxResult`、`TableDataInfo`、全局异常处理及稳定 `errorCode`，不新增第二套响应包装或业务专属 `@RestControllerAdvice`。Springdoc 是 API 契约事实源，接口变化后同步前端快照。

### 当前仓库的参考样板：参数设置

优先阅读现有的“参数设置”链路：

| 要看什么 | 现有文件 | 可参考的做法 |
| --- | --- | --- |
| Controller | `platform-server/src/main/java/com/platform/web/controller/system/SysConfigController.java` | 构造器注入、HTTP Method、`@Validated`、`@PreAuthorize`、写操作 `@Log`、统一响应和分页 |
| 请求与响应 | `platform-server/src/main/java/com/platform/web/domain/request/system/Config*Request.java`、`domain/vo/system/ConfigVo.java` | 创建/修改/查询分开定义，使用 Jakarta Validation，响应只列出对外字段 |
| 显式转换及测试 | `platform-server/src/main/java/com/platform/web/assembler/ConfigApiAssembler.java`、`src/test/java/com/platform/web/assembler/ConfigApiAssemblerTest.java` | 输入白名单、默认值和输出字段的针对性断言 |
| Service、Mapper、XML | `platform-system/src/main/java/com/platform/system/service/impl/SysConfigServiceImpl.java`、`mapper/SysConfigMapper.java`、`src/main/resources/mapper/system/SysConfigMapper.xml` | 现有 Service → Mapper/XML 调用链、绑定参数和字段列表 |
| 前端契约 | `java-react-template/frontend/src/modules/system/api/config-api.ts`、`ConfigsPage.tsx` | API 路径、权限码和按钮可见性与后端对应 |

这是**平台功能的实现参考**，新业务仍全部放进 `platform-business` 的同领域目录，不照搬 `platform-server`/`platform-system` 的位置。样板 Service 保留字段注入、启动时加载缓存、Controller 中唯一性校验等历史写法，且缺少可作为完整验收依据的权限/数据库集成测试；新业务使用构造器注入，把业务唯一性和事务/缓存一致性设计放在 Service，补目标数据库及普通角色测试。事务、多数据源和不可丢失审计按本文专项规则实现，不能仅凭该样板推断已满足。

## 事务与异步

- 持久化 Service 显式声明 `@DataSource(DataSourceType.MASTER)`；需要 Oracle 时使用独立的 `ORACLE` Service。数据源切换必须在事务取得连接前发生，同一事务不跨库。完整规则见[多数据源接入](operations/datasources.md)。
- `@Transactional` 标在具体 Service 实现的 public 业务方法上，由其他 Spring Bean 经代理调用。同类内部调用自身事务方法不会经过默认代理；不要依赖该调用开启新事务。只读查询可在确有收益时标 `readOnly = true`，写操作明确回滚行为；捕获异常后不能伪装成功。
- 长时间外部 HTTP 调用、文件处理和异步任务不直接包在数据库事务中。异步线程不自动继承调用线程的事务、安全上下文或数据源路由；需要这些上下文时按现有组件显式设计和测试。`@RepeatSubmit` 不能替代业务幂等。

- 状态迁移通过明确的 Service 方法校验；金额使用精确数值并定义币种、舍入，时间明确存储和业务时区。
- 选择条件更新、版本号、唯一约束或锁等并发策略；多表写入和批量操作明确回滚、部分成功和重试语义。RepeatSubmit 不替代幂等键与数据库唯一约束。
- 查询分页、限制最大页与批量规模，排序字段白名单，避免 N+1、SELECT *、无索引过滤、超大事务和一次性加载全部数据。删除、归档与审计保留期由业务设计。
- 缓存定义命名空间、TTL、容量、序列化、数据库更新后的失效顺序及故障行为；不缓存秘密和无界数据，不默认引入分布式锁。数据源和缓存细则分别见[多数据源](operations/datasources.md)、[共享缓存](operations/cache.md)。
- 外部调用配置认证、连接/读取超时、有限重试、幂等和失败分类；安全重试使用退避，返回内容校验、映射并脱敏。PythonServiceClient 仅用于兼容 worker 的 /internal/*，传播 X-Internal-Token 与 X-Request-ID；独立 Python Web 不提供该 worker 协议。
- AsyncManager 仅承担现有轻量异步日志；不可丢失任务、关键业务审计、消息/outbox、工作流、持久化调度和分布式事务都需单独设计，不能假定已具备。
- 文件校验大小、真实内容、扩展名和路径，访问按权限控制；公开 profile 目录不存敏感文件。导入限定模板、行数和全量/逐行失败语义；导出限制数据范围、字段与规模，大量处理先设计可靠异步能力。

## 日志与审计

| 日志 | 普通业务开发入口 | 现有处理与配置位置 |
| --- | --- | --- |
| 操作审计（新增、修改、删除、导入导出） | 在 `platform-business` 的 Controller 方法写 `@Log(title = "业务名称", businessType = BusinessType.INSERT)`，并加对应 `@PreAuthorize` | 注解定义在 `platform-common/.../annotation/Log.java`；`platform-core/.../aspectj/LogAspect.java` 采集并脱敏，经 `AsyncFactory.recordOper` 写入 `platform-system` 的操作日志 Service/Mapper，最终是 `sys_oper_log` 表 |
| 程序运行与排障日志 | 在所属 Service/集成适配器用 SLF4J `Logger` 参数化记录必要上下文 | `platform-server/src/main/resources/application.yml` 定义文件位置和结构化格式；`application-local.yml`、`application-test.yml`、`application-production.yml` 控制环境级别与格式；变量说明在 `java-react-template/backend/.env.local`、`.env.production`，完整约定见[可观测性文档](operations/observability.md) |
| 登录日志 | 一般业务不写；沿用平台认证流程 | `AsyncFactory.recordLogininfor` 写登录日志表，与普通操作审计分开 |

`@Log` 默认保存请求和响应参数。请求或响应有密码、Token、个人敏感信息或大对象时，在该 Controller 方法设置 `isSaveRequestData = false`、`isSaveResponseData = false`，或明确列出 `excludeParamNames`；内置掩码只是第二道保护。`@Log` 不提供权限控制，也不保证关键业务审计一定持久化：现有操作日志经轻量异步任务写入，不适合作为不能丢失的业务审计记录。

新增普通日志写在所属业务类，使用如 `log.info("订单 {} 状态变更为 {}", orderId, status)` 的参数化格式；异常尽量只在负责处理的位置记录一次，不输出秘密或整份请求。仅需调整日志级别、输出文件或 JSON 格式时改对应环境配置和模板；只有明确维护日志基础设施的任务才修改 `LogAspect`、`AsyncFactory` 或全局 logging 配置。默认本地可读控制台日志位于 `.runtime/backend.log`，结构化文件位于 `.runtime/logs/platform-backend.json.log`；生产具体路径由环境注入的 `LOG_FILE` 决定。

## 测试与交付

| 变化 | 最低验证 |
| --- | --- |
| 纯业务规则或 Assembler | 不启动 Spring 的单元测试，覆盖正常、边界、失败 |
| Controller、认证或权限 | HTTP/MockMvc 测试，覆盖校验、401、403、成功和响应字段；普通角色不能用管理员代替 |
| Bean 装配、配置绑定或条件装配 | 聚焦的 Spring 上下文测试，验证启用、关闭和缺失配置行为 |
| Mapper、事务或并发 | 目标 PostgreSQL/Oracle 集成测试；数据库由 DBA 预备，测试不建表、不写种子，不用 H2 证明目标方言 |
| API 或前端契约 | 真实后端的 Springdoc 快照、前端路径/权限码/请求与响应映射核对 |

后端统一运行 `bash ./verify.sh`。没有项目要求的 Java/Maven 工具链时，做 POM/XML、SQL 方言和文档契约静态检查，并明确未编译、未运行的边界；静态检查不能替代 Spring 启动或数据库验证。测试方式参考[Spring Boot 官方测试文档](https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html)。

- 功能设计必须覆盖角色/数据范围、401/403、输入边界、事务失败、并发/幂等、缓存/外部依赖故障与恢复。未知异常只返回通用消息，个人字段最小化，日志与审计排除秘密。
- 数据库表、索引、约束、菜单和种子只写入 [DBA 输入](database/README.md)，应用、启动、安装、构建和默认测试不自动执行。
- 容量目标以实际数据量、并发、连接/线程预算及压测为依据；未测目标不得写成已验证结果。
- API、权限、字典和数据结构兼容性要有明确方案；数据先兼容旧代码，回滚评估不可逆数据变化及缓存状态。配置逐项说明中文用途、单位、默认策略与敏感性，真实凭据不进入标准文件或交付模板。
- 不自动引入多租户、对象存储/病毒扫描/签名 URL、业务消息队列、可靠任务、工作流、分布式事务、自动迁移、OpenTelemetry 或集中告警系统。真实需求先设计并验证，再扩展基础设施。
- 交付核对接口路径、权限码、DTO/VO、错误、事务、目标 SQL、OpenAPI、配置、DBA 输入、测试及回滚。列出实际通过项、未执行项和环境限制；部署、容器、代理及远程目录操作另按授权执行。
