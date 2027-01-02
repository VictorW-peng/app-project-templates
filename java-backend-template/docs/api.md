# 接口与权限

本标准适用于 Java 后端的全部 Controller/API。新增接口前必须先确定访问级别，再设计权限码、参数校验、统一响应、事务、操作日志和数据权限。不能通过试错注解或直接修改全局 Security 配置来“临时放行”。

## 1. 三种访问级别

| 级别 | 写法 | 实际含义 | 典型用途 |
| --- | --- | --- | --- |
| 匿名公开 | `@Anonymous` | 无 Token 也可访问 | 登录前公开信息、公开回调、公开查询 |
| 仅需登录 | 不加 `@Anonymous`，也不加 `@PreAuthorize` | 必须登录，但不检查细粒度权限 | 当前用户信息、所有登录用户都需要的选项数据 |
| 权限控制 | `@PreAuthorize("@ss.hasPermi('business:order:list')")` | 必须登录且拥有指定权限 | 管理列表、新增、修改、删除、导入、导出 |

关键规则：

- 全局安全配置最终使用 `anyRequest().authenticated()`，因此删除 `@PreAuthorize` 不会让接口变成匿名，只会变成“任意登录用户可访问”。
- 业务接口默认使用权限控制。只有需求明确说明“所有登录用户均可使用”时，才能省略 `@PreAuthorize`。
- 只有需求明确说明“未登录用户也必须访问”时，才能使用 `@Anonymous`。
- `/auth/login`、只读健康与 Prometheus 端点、静态资源和开发期 OpenAPI 地址已由 `SecurityConfig` 明确放行；`/actuator/metrics/**` 与 `/actuator/info` 需要监控权限。普通业务不得继续向全局配置硬编码公开路径，优先使用 `@Anonymous`。

## 2. 权限接口

单一权限：

```java
@PreAuthorize("@ss.hasPermi('business:order:list')")
@GetMapping("/list")
public TableDataInfo list(OrderQuery query)
{
    startPage();
    return getDataTable(orderService.selectOrderList(query));
}
```

任意一个权限：

```java
@PreAuthorize("@ss.hasAnyPermi('business:order:list,business:order:query')")
```

角色判断：

```java
@PreAuthorize("@ss.hasRole('admin')")
@PreAuthorize("@ss.hasAnyRoles('admin,manager')")
```

- 权限码统一使用 `<模块>:<资源>:<动作>`，业务默认如 `business:order:list`。
- 常用动作是 `list`、`query`、`add`、`edit`、`remove`、`import`、`export`。
- 权限目录中的记录（如 `sys_menu.perms`）和 `@PreAuthorize` 必须完全一致；只写后端注解而不授予对应角色权限，会导致普通角色始终返回 403。
- 超级管理员通过 `*:*:*` 获得全部权限，不能以超级管理员测试通过代替普通角色授权测试。
- 一个写接口不得借用宽泛的 `list` 权限；新增、修改、删除等操作分别使用对应动作权限。

## 3. 仅登录接口

不加 `@Anonymous` 和 `@PreAuthorize`：

```java
@GetMapping("/options")
public AjaxResult options()
{
    return success(orderService.selectAvailableOptions(getUserId()));
}
```

此接口仍经过 JWT 认证，可以安全使用 `getUserId()`、`getUsername()` 或 `SecurityUtils`。仅当所有合法登录用户都应访问该能力时使用；否则必须增加权限注解。

## 4. 匿名接口

方法级公开优先：

```java
@Anonymous
@GetMapping("/public/{orderNo}")
public AjaxResult publicInfo(@PathVariable String orderNo)
{
    return success(orderService.selectPublicInfo(orderNo));
}
```

`@Anonymous` 也能标在 Controller 类上，但这会公开该类全部接口，除专门的公开 Controller 外禁止使用。

`PermitAllUrlProperties` 在启动时收集匿名 URL，把路径变量转换为 `*`，并保留 `@GetMapping`、`@PostMapping` 等声明的 HTTP Method。因此公开 GET 不会自动放开同路径的 POST、PUT 或 DELETE。没有声明 Method 的通用 `@RequestMapping` 会按所有方法放行，匿名接口禁止使用这种模糊映射。因此：

- 匿名路径必须使用专属且明显的 `/public/**` 路径空间。
- 匿名方法必须使用明确的 `@GetMapping`、`@PostMapping` 等方法限定；不得使用未限定 HTTP Method 的 `@RequestMapping`。
- 匿名方法不得读取 `getUserId()`、`getLoginUser()` 或假设一定存在 Token。
- 不得匿名开放管理列表、导出、导入、修改、删除、批量操作、权限配置或包含敏感字段的详情接口。
- 公开接口必须明确返回字段白名单，不能直接返回包含内部字段的管理 Domain。
- 涉及回调时还需设计签名、时间戳、防重放和幂等，`@Anonymous` 本身不提供这些安全能力。

## 5. Controller 基本结构

```java
@RestController
@RequestMapping("/business/order")
public class OrderController extends BaseController
{
    private final IOrderService orderService;

    public OrderController(IOrderService orderService)
    {
        this.orderService = orderService;
    }

    @PreAuthorize("@ss.hasPermi('business:order:add')")
    @PostMapping
    public AjaxResult add(@Validated @RequestBody OrderCreateRequest request)
    {
        Order order = OrderApiAssembler.toDomain(request, getUsername());
        return toAjax(orderService.insertOrder(order));
    }
}
```

- Controller 负责 HTTP 映射、权限、参数校验、当前用户信息和响应转换，不承载复杂业务规则。
- 上例为结构片段，`OrderCreateRequest`、`Order` 和 `OrderApiAssembler` 由真实业务在 business 领域内定义；Assembler 只映射白名单业务字段，审计人取服务端当前用户，不能从请求覆盖。
- 业务规则与事务放在 Service；SQL 和数据映射放在 Mapper/XML。
- 新代码优先使用构造器注入，避免继续扩散字段注入。
- 路径使用名词资源，HTTP Method 表达操作；批量、导入导出等非标准操作保持项目现有风格。

## 6. 参数与校验

- 新业务写接口使用独立 Request DTO，公开接口使用字段白名单 Response VO；不得直接把持久化 Domain 作为匿名响应或不受控写入对象。现有系统 Controller 的 Domain 直传属于兼容代码，不作为新业务模板。
- DTO/VO 放在 API 所属领域的 `domain/request`、`domain/vo`，通过显式 Assembler 转换；自定义业务包括 Controller 全部位于 `app-business` 的 `com.app.business.<domain>` 下，Controller 放在同领域 `controller` 包。严禁使用反射式全字段拷贝覆盖审计、密码、状态或数据权限字段。
- JSON 请求使用 `@Validated @RequestBody`，Domain/DTO 使用 Jakarta Validation 注解表达必填、长度和格式。
- 路径参数显式使用 `@PathVariable`，查询参数使用查询对象；不能用无类型 `Map` 代替稳定契约。
- 新增与修改校验规则不同的时候使用校验分组，不能在 Controller 中堆积重复字段判断。
- 唯一性、状态迁移、关联存在性和越权判断属于 Service 业务校验，不能只依赖数据库异常。
- 上传大小、扩展名和内容检查复用现有上传安全能力，不信任客户端文件名或 MIME。

## 7. 统一响应与分页

- 普通成功和失败返回 `AjaxResult`，使用 `success()`、`error()`、`warn()` 或 `toAjax()`。
- 错误响应同时返回数字 `code` 和稳定字符串 `errorCode`；业务错误码按[`业务错误码标准`](#错误码)定义，客户端不得解析中文 `msg` 做逻辑判断。
- 分页列表返回 `TableDataInfo`：先调用 `startPage()`，紧接着执行一次 Mapper 列表查询，再调用 `getDataTable(list)`。
- `startPage()` 与查询之间不得夹入其他数据库查询，否则 PageHelper 可能分页错误的语句。
- 不创建第二套 `Result`、`Response` 或分页包装；客户端按 `{ code, msg, data, rows, total }` 解析统一响应。
- 文件下载直接写 `HttpServletResponse`，失败时遵循现有下载/导出处理方式。
- 业务异常交给全局异常处理，不在每个 Controller 重复 `try/catch` 后吞掉堆栈。
- `ServiceException` 只携带可安全展示的业务提示；未知异常只记录类型与请求关联，对客户端返回固定通用消息，禁止回传 SQL、类名、文件路径或第三方响应原文。

## 8. 操作日志

登录与退出写入 sys_logininfor。管理变更同事务写 sys_oper_log，示例访问通过 AccessAudit 记录，失败与拒绝在操作结束后单独登记。只记录应用、请求 ID、操作者、动作、目标、结果与已校验的角色或权限标识。拒绝审计存储不可用时只记录固定告警。禁止保存请求正文、密码、令牌或原始异常。审计不能替代权限校验。

- 网页换人时，实际删除旧会话才为旧成员写 `logout`（204）。新成员验密后按数字成员 ID 记录 `login` 的最终状态。两条记录使用同一请求 ID，签发失败也保留先前的撤销。未通过验密时登录主体记为 `-`。
- 创建和替换的授权差异写在 `sys_oper_log.oper_param`。例如 `added=[102] removed=[100]`、`added=[] removed=[business:example:query]`。首次清空列出被移除项，重复清空记为 `added=[] removed=[]`。每行两侧各最多 45 项，按应用、请求、操作者、动作、目标合并同一操作的所有行。任一行写入失败会回滚整次变更。
- 改密按验过的旧散列和当前会话版本条件更新。相同旧值仅首个写入生效，成功记录为 204。旧值已变更时返回 401。

## 9. 事务与幂等

- 单表单次写入可直接返回影响行数；多个写操作必须在 Service 的 public 方法上使用 `@Transactional`。
- 事务方法内抛出异常触发回滚，不能捕获异常后返回成功。
- Controller 不开启事务，Mapper 不处理业务事务。
- 导入、批量授权、状态流转和外部回调必须明确重复请求行为；需要时复用防重复提交能力或设计业务唯一键。
- 外部系统调用与数据库事务组合时必须明确超时、补偿和重试边界，不能把不受控网络调用长期包在数据库事务内。
- `@RepeatSubmit` 只用于短时间内相同 URL 和参数的重复提交拦截，不等价于业务幂等。支付、回调、审批和创建类接口仍需业务幂等键、唯一约束及可查询的处理结果。
- 匿名接口使用 `@RepeatSubmit` 时没有 Token 可参与隔离，必须评估不同调用方被同一路径/参数相互影响的风险。

## 10. 限流与敏感数据

- 对匿名查询、公开回调和高成本接口按容量评估使用 `@RateLimiter`；`LimitType.DEFAULT` 是方法级全局限流，`LimitType.IP` 是按请求 IP 限流。
- 代理后的客户端 IP 可信边界必须由部署代理和应用共同确认，不能在未配置可信代理时把任意转发头当成真实 IP。
- 限流通过 CacheService 使用所选 Redis/database 后端；当前实现发生缓存或限流异常时直接拒绝请求。关键接口需在设计中确认该失败关闭行为，并覆盖所选缓存后端的故障场景。
- 返回对象的手机号、身份证、银行卡、地址等字段按需求使用 `@Sensitive` 和 `DesensitizedType`，但脱敏不能替代字段最小化与权限控制。
- 密码、Token 和密钥不得出现在响应、操作日志、异常消息、缓存可视化键或普通业务日志中。

## 11. 数据权限

- 部门或本人数据范围在 Service 查询方法使用 `@DataScope(deptAlias = "d", userAlias = "u")`。
- 注解中的别名必须与 Mapper SQL 实际表别名一致，Mapper 必须包含框架生成的数据范围条件；只加注解而 SQL 不消费条件不会生效。
- 详情、修改和删除不能只依赖列表数据范围，必须校验目标记录是否在当前用户可操作范围内。
- 匿名接口不能使用依赖登录用户的数据权限逻辑。

## 12. 数据库与字段安全

- PostgreSQL 主库 Mapper XML 使用 PostgreSQL 兼容 SQL；Oracle 扩展业务使用独立 Oracle Mapper/XML 和显式数据源 Service，遵循 [多数据源接入](operations/datasources.md)。分页交给 PageHelper。
- 排序字段必须经过现有白名单/转义逻辑，禁止把任意客户端字符串直接拼接到 SQL。
- 查询必须明确字段，敏感字段默认不返回；不能因为 Domain 中存在字段就自动暴露给 API。
- 接口不建表、不迁移、不写种子。PostgreSQL 主库由[受控入口](startup.md)执行已审核的 Flyway 修订（`prepare` 或独立 `db-migrate`）。绑定后 `local` 默认 `auto`，`test` 和 `production` 默认 `validate`。仅外管库和 Oracle 扩展库由 DBA 独立交付结构。

## 13. 接口安全验收

每个新接口至少验证与其级别对应的场景：

- 权限接口：无 Token 返回 401；已登录但无权限返回 403；有权限返回 200。
- 仅登录接口：无 Token 返回 401；任意合法登录用户按需求返回 200。
- 匿名接口：无 Token 返回 200；同 URL 的其他 HTTP Method 仍保持认证或权限控制。
- 写接口：校验失败、重复数据、越权目标和事务回滚行为符合预期，并产生正确操作日志。
- 分页接口：`rows`、`total`、筛选、排序和数据权限同时正确。
- 菜单与权限：核对显式授权、注解与界面裁剪一致，验证撤权后服务端立即拒绝。

设计和验收场景统一记录在[功能设计模板](designs/template.md)中。权限范围未定时不得默认公开。

## 错误码

错误响应继续兼容若依 `{ code, msg }`，并增加稳定字符串字段 `errorCode`。客户端界面可以显示 `msg`，自动化逻辑、监控和跨系统调用只能判断 `errorCode`，不得解析中文消息。

### 命名规则

- 格式为 `<DOMAIN>.<REASON>`，只使用大写字母、数字和下划线，例如 `ORDER.STATUS_CONFLICT`。
- `COMMON`、`AUTH`、`SYSTEM` 由基座保留；业务模块使用稳定领域名，不使用 Controller 或数据库表名。
- 一个语义永久对应一个错误码；修改提示文字不能修改错误码。
- 业务错误枚举实现 `com.app.common.error.ErrorCode`，放在所属业务模块的 `error` 包。
- 不为数据库、类名、SQL、第三方原始错误创建可对外暴露的错误码。

### 基座错误码目录

| errorCode | code | 含义 |
| --- | ---: | --- |
| `COMMON.INVALID_ARGUMENT` | 400 | 参数缺失、格式或类型错误 |
| `AUTH.LOGIN_FAILED` | 401 | 用户名、密码或账号状态校验失败 |
| `AUTH.UNAUTHORIZED` | 401 | 未登录、令牌无效或过期 |
| `AUTH.FORBIDDEN` | 403 | 已登录但权限不足 |
| `COMMON.NOT_FOUND` | 404 | 资源不存在 |
| `COMMON.METHOD_NOT_ALLOWED` | 405 | HTTP Method 不支持 |
| `COMMON.CONFLICT` | 409 | 唯一性、版本或状态冲突 |
| `COMMON.RATE_LIMITED` | 429 | 请求频率超过限制 |
| `BUSINESS.OPERATION_FAILED` | 500 | 通用业务失败兼容码，新增业务使用领域错误码 |
| `SYSTEM.INTERNAL_ERROR` | 500 | 未知系统异常，对外固定提示 |
| `COMMON.WARNING` | 601 | 若依兼容警告 |

### 使用方式

```java
throw new ServiceException(OrderErrorCode.STATUS_CONFLICT);
```

业务错误枚举实现 `ErrorCode` 的三个 getter。Controller 不自行拼接系统异常；参数错误由 Jakarta Validation 和全局异常处理器转换，领域校验由 Service 抛出携带 `ErrorCode` 的 `ServiceException`。

## 基础操作与权限矩阵

基础契约共 12 条路径、14 项操作。下表与 Controller 代码都省略 `/api` 上下文，例如 `GET /auth/me` 的 HTTP 地址为 `GET /api/auth/me`。助手内部接口和芯境选配接口另列完整路径。

| 方法与路径 | 准入条件 | 输入 → 成功结果 | 审计 |
| --- | --- | --- | --- |
| `POST /auth/login` | 匿名 | `username`、`password` → `user`、`expires_in`。网页设置 HttpOnly Cookie，API 另返回 `access_token` 和 `token_type` | 登录 |
| `GET /auth/me` | 登录 | 无 → `user` 和剩余秒数 `expires_in` | 无 |
| `POST /auth/logout` | 持有凭据 | 空正文 → 204，已失效仍返回 204，缺凭据返回 401 | 退出 |
| `PUT /auth/password` | 登录 | 旧密码、新密码 → 204，旧密码错误返回 401 `invalid_credentials` | 改密 |
| `GET /admin/members` | `system:user:list` | 分页 → 成员列表 | 拒绝 |
| `GET /admin/members/role-options` | `system:user:list` | 分页 → 可分配角色 | 拒绝 |
| `POST /admin/members` | `system:user:add` | 创建信息 → 成员 | 创建 |
| `PUT /admin/members/{id}/roles` | `system:user:edit` | `role_ids` → 成员 | 分配 |
| `PUT /admin/members/{id}/status` | `system:user:status` | `enabled` → 成员 | 启停 |
| `GET /admin/roles` | `system:role:list` | 分页 → 角色列表 | 拒绝 |
| `GET /admin/permissions` | `system:role:list` | 无 → 可配置权限 | 拒绝 |
| `POST /admin/roles` | `system:role:add` | 创建信息 → 角色 | 创建 |
| `PUT /admin/roles/{id}/permissions` | `system:role:edit` | `permissions` → 角色 | 授权 |
| `GET /business/example` | `business:example:query` | 无 → 只读台账 | 访问 |

### 认证接口参考

- 四项认证操作遵循[认证契约](../../standards/auth-contract.md)，错误统一为 `{"error":{"code","message","details"}}`。变更同步 `AuthControllerContractTest` 与 Springdoc 快照。
- 登录不得带 Authorization。网页登录和 Cookie 写入均携带 `X-App-Client: browser` 及单一准确 Origin。缺防护返回 403，混合或重复凭据返回 400。API 登录不带网页头、Origin 或本应用 Cookie，后续仅使用 `Authorization: Bearer <token>`。
- 密码非空白、8–256 字符且最多 72 个 UTF-8 字节。停用与错密均返回 401 `invalid_credentials`。缺失、重复或多余的登录字段返回 400 `invalid_request`。

- 签发沿用验密时的 `session_version`。每次请求按应用、环境和随机登录 ID 读取[会话](operations/cache.md#会话期限与撤销)，复核成员、版本、角色、权限和 UTC 绝对到期时间。成功审计后再核对到期时间，Cookie 按剩余秒数设置。读取不续期、不回写，退出仅撤销本次登录。
- 停用时状态从 0 变为 1，同事务递增会话版本。重新启用保留版本，旧凭据不会复活。改密同时校验旧散列、成员有效性与会话版本。

## 应用授权与示例

[基础操作与权限矩阵](#基础操作与权限矩阵)中的管理及示例操作成功返回 HTTP 200，分页用 `rows` 与 `total`，其余用 `data`。错误 HTTP 状态与数字 `code` 一致。无权 403，目标不存在 404，重名 409，无效参数或关联 400，存储异常 500。

- 首管（成员与角色 ID 均为 1）持有 `*:*:*`。`member-manager` 管理普通成员及其普通角色分配，`role-manager` 管理普通角色与可分配业务权限。内置管理角色本身不授予业务权限。
- 整组替换先锁定目标，再读当前关联并校验全部输入，按标识排序记录增减。替换与[成功审计](#8-操作日志)同事务提交，任一失败全部回滚。并发写入按锁顺序生效，重复提交同一集合不改变授权，仍记录空差异。

- 列表按 ID 升序。pageNum 正整数默认 1，pageSize 为 1–100 默认 10。先分页主体，再批量加载关联。角色选项仅含 id、key 和 name。
- 开通传 username、display_name、password、role_ids。账号与名称去首尾空白后 1–30 字符。开通至少一个角色，替换可清空，最多 100 个有效正整数 ID。启停仅传 enabled 布尔值。首管与本人不可变，普通成员管理员不能管理持管理角色的成员。仅首管可分配两种管理角色。
- 建角色传 key、name、permissions，键匹配 `^[a-z][a-z0-9-]{0,99}$`，名称去首尾空白后 1–30 字符。仅允许已启用且属于显式目录的业务权限。普通项目可选 `business:example:query`（查看示例业务），开启助手后还可选 `business:agent:use`（使用助手）。可独立勾选、全选或清空。内置角色只读，普通角色整组替换权限，空数组清空。所有写入只接收列出的字段，数组必传且不重复。
- 产线工装台账仅提供 GET，返回 data.items，每项含正整数 id、title 和 description。替换示例时同步业务模块、权限种子及测试。
- local 可读 `/api/v3/api-docs/system`。工程 verify 的 SystemOpenApiTest 使用隔离 MockMvc 导出 `app-server/target/openapi/system.json`，以 `/api` 为 server 基址。前端显式设置 OPENAPI_SOURCE 同步，禁止手修生成物。

## 选装助手的服务访问

[服务间协议和样例](../../standards/agent-access-v1.md)仅供受信 Agent。四个公开认证操作和网页 OpenAPI 不变。三条 POST 仅在启用后可用，开关关闭、方法或路径不匹配时不提供服务。生产内网 HTTPS，站点代理拒绝内部路径及服务鉴别头，禁止缓存或重定向。

| 路径 | 核验及结果 |
| --- | --- |
| `/api/internal/agent/v1/resolve` | 检查实际方法、来源和单一凭据。返回成员编号及按次登录引用 |
| `/api/internal/agent/v1/decide` | 精确复核该次登录。应用检查成员，助手检查助手权，工具与历史复用额外检查台账权及登记范围。不取数 |
| `/api/internal/agent/v1/tooling/in-use` | 服务鉴别、原登录、两权和范围均通过后，按结构化状态返回在用工装的 id、name |

配置默认 `AGENT_BRIDGE_ENABLED=false`。选装时 `AGENT_BRIDGE_APP_ID` 精确对齐同一环境显式 `AGENT_ID`，`AGENT_BRIDGE_TOKEN` 每应用和环境独立注入，不复用 JWT 或 MCP 密钥。Agent 仅从固定应用源查询，`AGENT_BRIDGE_COOKIE_NAME` 与实际网页 Cookie 名相同。部署按[数据库说明](database/README.md)先验权限。关闭开关时无需配置服务密钥，角色选项目录不显示助手。

- 每次核验服务令牌与应用绑定。进入助手需 `business:agent:use`，直接查台账需 `business:example:query`。派发工具、复用历史与实际取数必须同时满足这两项权限，并匹配已登记的来源和范围。仅允许模型发起、参数为空对象的工装工具。
- 授权目录取业务白名单与有效权限行的交集。受控修订 `V3` 登记助手权限，不给已有角色补权。原登录失效不得改用其他登录，无法核验即停止，不自动重试。
- 后续请求使用原登录引用，不得再携带用户凭据。按该次登录复核成员状态、会话版本、当前授权和绝对期限，不续期或回写。审计仅含应用、请求、经核验的成员、内部动作、状态、时间及可用的运行和调用标识。禁止把引用、服务鉴别信息、请求正文、工装详情、Cookie 或完整 URL 写入日志。

## 可选芯境入口与成员关联

默认 `AUTH_LOGIN_MODE=local`，不注册芯境路由。接入时固定为 `xinjing`，关闭入口仍保留同一模式。先核对[芯境身份与首管](database/README.md#芯境身份与首管)，受控库由 Flyway `V2` 准备身份表、`V5` 准备票据消费表。选配组 `xinjing` 单独导出至 `app-server/target/openapi/xinjing.json`，共两条路径、三项操作。

| 方法与路径 | 准入和结果 |
| --- | --- |
| GET `/api/xinjing/entry` | 仅精确导航，单个非空 `xj_token` 至多 8192 字符。无正文，固定 303，无缓存、不转发 `Referer`。Bearer、重复应用 Cookie、预取、子资源请求均拒绝。 |
| GET `/api/admin/xinjing/identities` | `system:user:list`。按 pageNum、pageSize 分页返回待授权 id、subject_hint、UTC first_seen_at。改传重复键 member_ids 时最多 100 个不重复正整数，返回 member_id、source 及可选 subject_hint。两种查询都允许 rows 为空数组。local、both、xinjing 仅表示来源。 |
| POST `/api/admin/xinjing/identities` | 待授权用 pending_id 和手工核对的 expected_sub，预关联用 sub，拒绝首尾空白。身份方式与开通或关联方式各选一种，混填、显式 null 或缺项返回 400。开通用 display_name 和非空普通 role_ids，需 `system:user:add`。关联用 member_id，需 `system:user:edit`。沿用站点来源、网页标记或单一 Bearer 和原 Member 响应。错配、抢占或重复确认返回 409。待授权记录锁定后发生的拒绝只以该记录内部编号为审计目标。查无记录时目标留空。禁止关联本人、管理身份、停用或已绑定成员。 |

首跳票据的 `jti` 必须非空，UTF-8 长度最多 512 字节，不含 NUL 和首尾空白。验签和声明校验通过后，在查询成员前独立提交消费记录。即使待授权、准入失败或签发失败，重试也需要新票据。重复使用有效期内的同一标识会返回 303，跳转至 `login#xj-error`，不签发 Cookie，也不撤销当前会话。

首跳验签后的 `sub` 与预关联输入 `sub` 必须非空，按 UTF-8 计最多 1024 字节，不含 NUL，首尾无空白。原值匹配，不修剪或截断。模板按 PostgreSQL 唯一键及 Oracle 列兼容性设定此本地存储边界，完整票据仍独立限制为 8192 字符。主体无效时首跳转至 `#xj-error`，预关联返回 400，均不登记。确认时 `expected_sub` 与锁定记录按原文精确比较，不符返回 409。

入口只用本应用、当前环境的受信 RSA 公钥。设置 `XJ_ENTRY_ENABLED=true` 时必须注入 `XJ_PUBLIC_KEY_FILE`（容器或进程可读的只读 X.509 PUBLIC KEY PEM 路径）、`XJ_KID`、`XJ_AUDIENCE`、`XJ_RESOURCE_CODE`。核对 RS256、xj-app+jwt、发行方 xinjing、主体与票据标识、受众和资源编码，以及 iat ≤ 当前时间 < exp。拒绝任意明文身份替代。只信验签后的 issuer 和 subject。

未关联策略 `XJ_FIRST_VISIT` 默认 pending，唯一登记。prelinked 不登记。base_role 还需 `XJ_BASE_ROLE_KEY` 指定已启用的普通角色。角色失效、属于管理角色、含管理权限或通配权限时，回滚本次登记，返回 `#xj-denied`。核验异常和存储故障返回 `#xj-error`。已有绑定优先检查原成员，不重授已撤授权。接入后禁止新建本地 xj- 前缀账号。local 环境保留本地账号；test、production 仅允许 `XJ_LOCAL_MEMBER_IDS` 明确列出的本地口令成员使用网页登录、API 登录和改密，默认空。入口开关不放宽限制。

导航基址按 AUTH_COOKIE_PATH 去掉结尾 api。成功到 `app#xj-entered`，失败到 `login` 加 `#xj-pending`、`#xj-denied`、`#xj-disabled` 或 `#xj-error`。未获准前不处理旧登录。获准后仅撤请求携带的旧次，失败不恢复已撤销的登录。使用相同的固定到期与停用机制。入口票据不进入会话、助手、审计或响应。

代理与应用都需容纳最大票据和现有 Cookie。应用请求行与请求头合计上限 32 KiB，票据仍限 8192 字符。请按[运行说明](operations/runtime.md#可选芯境部署)验证整条链路，不启用容器访问日志。代理须移除站点前缀、仅将首跳送入应用，禁止回退给 SPA，故障时转至干净错误页。各层关闭原始查询串、完整 URL、主体、票据、Cookie、请求正文和认证头记录。生产用 HTTPS，落地页同步执行 no-store 与 no-referrer。首跳不代表全局退出或实时撤权。
