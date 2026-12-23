# 接口与权限

本标准适用于 Platform Java 后端的全部 Controller/API。新增接口前必须先确定访问级别，再设计权限码、参数校验、统一响应、事务、操作日志和数据权限。不能通过试错注解或直接修改全局 Security 配置来“临时放行”。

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
- `/login`、`/captchaImage`、静态资源和开发期 OpenAPI 地址已由 `SecurityConfig` 明确放行；普通业务不得继续向全局配置硬编码公开路径，优先使用 `@Anonymous`。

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
- `sys_menu.perms`、前端按钮权限和 `@PreAuthorize` 必须完全一致；只写后端注解而不配置角色菜单权限，会导致普通角色始终返回 403。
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
    @Log(title = "订单管理", businessType = BusinessType.INSERT)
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
- DTO/VO 放在 API 所属领域的 `domain/request`、`domain/vo`，通过显式 Assembler 转换；自定义业务包括 Controller 全部位于 `platform-business` 的 `com.platform.business.<domain>` 下，Controller 放在同领域 `controller` 包。严禁使用反射式全字段拷贝覆盖审计、密码、状态或数据权限字段。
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
- 不创建第二套 `Result`、`Response` 或分页包装；前端继续解析 `{ code, msg, data, rows, total }`。
- 文件下载直接写 `HttpServletResponse`，失败时遵循现有下载/导出处理方式。
- 业务异常交给全局异常处理，不在每个 Controller 重复 `try/catch` 后吞掉堆栈。
- `ServiceException` 只携带可安全展示的业务提示；未知异常必须仅在服务端记录完整堆栈，对客户端返回固定通用消息，禁止回传 SQL、类名、文件路径或第三方响应原文。

## 8. 操作日志

写操作和敏感读取按现有 `@Log` 机制审计：

```java
@Log(title = "订单管理", businessType = BusinessType.UPDATE)
```

常见类型使用 `INSERT`、`UPDATE`、`DELETE`、`IMPORT`、`EXPORT`、`CLEAN`、`GRANT`。

- 登录密码、Token、密钥、个人敏感数据和大文件内容不得进入日志。
- 请求含敏感字段时使用 `isSaveRequestData = false` 或 `excludeParamNames`；响应敏感时使用 `isSaveResponseData = false`。
- 只添加 `@Log` 不等于具备权限控制，写接口仍必须有 `@PreAuthorize`。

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
- 密码、Token、密钥和验证码不得出现在响应、操作日志、异常消息、缓存可视化键或普通业务日志中。

## 11. 数据权限

- 部门或本人数据范围在 Service 查询方法使用 `@DataScope(deptAlias = "d", userAlias = "u")`。
- 注解中的别名必须与 Mapper SQL 实际表别名一致，Mapper 必须包含框架生成的数据范围条件；只加注解而 SQL 不消费条件不会生效。
- 详情、修改和删除不能只依赖列表数据范围，必须校验目标记录是否在当前用户可操作范围内。
- 匿名接口不能使用依赖登录用户的数据权限逻辑。

## 12. 数据库与字段安全

- PostgreSQL 主库 Mapper XML 使用 PostgreSQL 兼容 SQL；Oracle 扩展业务使用独立 Oracle Mapper/XML 和显式数据源 Service，遵循 [多数据源接入](operations/datasources.md)。分页交给 PageHelper。
- 排序字段必须经过现有白名单/转义逻辑，禁止把任意客户端字符串直接拼接到 SQL。
- 查询必须明确字段，敏感字段默认不返回；不能因为 Domain 中存在字段就自动暴露给 API。
- 数据库结构和初始化内容仍由 DBA 流程管理，接口实现不得自动建表、迁移或写种子。

## 13. 接口安全验收

每个新接口至少验证与其级别对应的场景：

- 权限接口：无 Token 返回 401；已登录但无权限返回 403；有权限返回 200。
- 仅登录接口：无 Token 返回 401；任意合法登录用户按需求返回 200。
- 匿名接口：无 Token 返回 200；同 URL 的其他 HTTP Method 仍保持认证或权限控制。
- 写接口：校验失败、重复数据、越权目标和事务回滚行为符合预期，并产生正确操作日志。
- 分页接口：`rows`、`total`、筛选、排序和数据权限同时正确。
- 菜单与按钮：普通角色通过 `sys_menu.perms` 获得与后端注解一致的权限，前端隐藏与后端拒绝形成双重保护。

## 14. AI 实现前检查

AI 在写接口前必须先回答：

1. 该接口是匿名、仅登录，还是权限控制？
2. 权限码和对应菜单/按钮是什么？
3. 请求 DTO、校验、返回字段和错误有哪些？
4. 是否涉及敏感日志、事务、幂等或数据权限？
5. 目标数据源（PostgreSQL/Oracle）、对应 SQL 和 DBA 变更输入是什么？
6. 401、403、成功、失败和越权场景如何测试？

上述问题没有答案时，先列出假设或向用户确认，不能默认公开接口或省略权限。

## 错误码

错误响应继续兼容若依 `{ code, msg }`，并增加稳定字符串字段 `errorCode`。前端可以显示 `msg`，自动化逻辑、监控和跨系统调用只能判断 `errorCode`，不得解析中文消息。

### 命名规则

- 格式为 `<DOMAIN>.<REASON>`，只使用大写字母、数字和下划线，例如 `ORDER.STATUS_CONFLICT`。
- `COMMON`、`AUTH`、`SYSTEM` 由平台保留；业务模块使用稳定领域名，不使用 Controller 或数据库表名。
- 一个语义永久对应一个错误码；修改提示文字不能修改错误码。
- 业务错误枚举实现 `com.platform.common.error.ErrorCode`，放在所属业务模块的 `error` 包。
- 不为数据库、类名、SQL、第三方原始错误创建可对外暴露的错误码。

### 平台错误码目录

| errorCode | code | 含义 |
| --- | ---: | --- |
| `COMMON.INVALID_ARGUMENT` | 400 | 参数缺失、格式或类型错误 |
| `AUTH.LOGIN_FAILED` | 401 | 用户名、密码、验证码或账号状态校验失败 |
| `AUTH.UNAUTHORIZED` | 401 | 未登录、令牌无效或过期 |
| `AUTH.FORBIDDEN` | 403 | 已登录但权限不足 |
| `COMMON.NOT_FOUND` | 404 | 资源不存在 |
| `COMMON.METHOD_NOT_ALLOWED` | 405 | HTTP Method 不支持 |
| `COMMON.CONFLICT` | 409 | 唯一性、版本或状态冲突 |
| `COMMON.RATE_LIMITED` | 429 | 请求频率超过限制 |
| `BUSINESS.OPERATION_FAILED` | 500 | 兼容旧业务错误；新业务应使用领域错误码 |
| `SYSTEM.INTERNAL_ERROR` | 500 | 未知系统异常，对外固定提示 |
| `COMMON.WARNING` | 601 | 若依兼容警告 |

### 使用方式

```java
throw new ServiceException(OrderErrorCode.STATUS_CONFLICT);
```

业务错误枚举实现 `ErrorCode` 的三个 getter。Controller 不自行拼接系统异常；参数错误由 Jakarta Validation 和全局异常处理器转换，领域校验由 Service 抛出携带 `ErrorCode` 的 `ServiceException`。

## 参数设置参考

| Method | Path | 访问级别 | 权限码 | Request DTO | Response VO | 幂等 | 操作日志 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GET | `/system/config/list` | 权限控制 | `system:config:list` | `ConfigQueryRequest` | `ConfigVo` | 不适用 | 否 |
| GET | `/system/config/{configId}` | 权限控制 | `system:config:query` | 路径参数 | `ConfigVo` | 不适用 | 否 |
| GET | `/system/config/configKey/{configKey}` | 权限控制 | `system:config:query` | 路径参数 | 字符串 | 不适用 | 否 |
| POST | `/system/config` | 权限控制 | `system:config:add` | `ConfigCreateRequest` | 无 | 依赖唯一键 | 是 |
| PUT | `/system/config` | 权限控制 | `system:config:edit` | `ConfigUpdateRequest` | 无 | 依赖主键 | 是 |
| DELETE | `/system/config/{configIds}` | 权限控制 | `system:config:remove` | 路径参数 | 无 | 重复删除返回失败 | 是 |
| DELETE | `/system/config/refreshCache` | 权限控制 | `system:config:remove` | 无 | 无 | 可重复 | 是 |
| POST | `/system/config/export` | 权限控制 | `system:config:export` | `ConfigQueryRequest` | Excel 文件 | 不适用 | 是 |

参数设置是平台功能的实现参考，新业务仍进入 platform-business。Controller 为 SysConfigController，请求使用 Config*Request，响应 ConfigVo，由 ConfigApiAssembler 显式转换；持久化模型、Mapper 和 XML 位于 platform-system。

接口、权限和字段以当前源码及 Springdoc 为准；`config_key` 依赖唯一约束，内置参数禁止删除，参数值不保存密码、Token、密钥或连接凭据。删除按项处理，遇到内置参数会抛出异常；现有 Service 未声明覆盖整批操作的事务，不能承诺整批数据库写入和缓存变更原子回滚。

逻辑缓存 key 为 sys_config:，物理隔离由 CacheService 命名空间实现。参数无 TTL；新增/修改更新对应 key，删除清理 key，刷新先清空后重载。支持 Excel 导出，不支持导入；导出上限、普通角色权限、并发唯一性、批量失败、真实数据库与缓存故障仍需专项验收，设计目标不代表已测结果。

现有 Service 的字段注入、启动加载缓存和 Controller 唯一性检查属于兼容写法。新业务采用构造器注入，把唯一性及事务/缓存一致性设计放在 Service，补普通角色和目标数据库测试。
