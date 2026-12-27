# React 与 Java 本地应用契约

供 [J1](issues/01-java.md) 和 [R1](issues/02-react.md) 共同实施，验收编号见[规格](spec.md)。固定期限、登录来源、撤销范围、管理入口来自平台 P1。平台已审阅并采用下列接口、权限分组与存储方案。

## 首批评审结论

- [交互简报](ui-brief.md)提供视觉和页面结构。用户确认沿用[可点击原型](prototype.html)的布局与交互，删除图片验证码及其演示开关。本批采用单顶栏、用户菜单、两页管理区和只读「产线工装台账」。示例条目只用下表的 `id`、`title`、`description`，标题为工装名称，描述写区域、使用状态与保管人。业务权限为 `business:example:query`。不做工装增改、重置密码、修改密码页面、嵌入式新流程或没有接口支持的筛选与列。
- 管理表单、校验、字段和权限以下表为准。首管可分配两种只读的管理角色。普通角色仅能配置示例查看权，禁止授予系统权限。开通成员必选角色。登录时停用和错密统一提示，避免暴露账号状态。
- 浏览器只消费服务端会话，脚本令牌禁存规则继续生效。服务端以成员版本使所有旧登录失效，无需维护第二份会话索引。前后端只认确切权限码和 `*:*:*` 超管权限。只允许本契约内的成员与角色授权接口，禁止恢复旧版通用后台。两端工程规则已同步。

## 前置审查

| 现行证据（本仓 master，cac0ec9） | 最小调整及理由 |
| --- | --- |
| [前端规则](../../react-frontend-template/AGENTS.md)、[宿主契约](../../react-frontend-template/docs/host-contract.md) 规定脚本令牌仅内存或显式会话存储，禁止写 Cookie。现有独立模式的登录、恢复、守卫、身份事件依赖 token，local 还关闭了登录要求 | 保持脚本禁存凭据。只允许服务端签发浏览器专用 HttpOnly Cookie。独立应用用 me 的结果判定身份，三环境都要求认证。平台消息、默认权限和旧令牌不参与独立模式授权。 |
| [Java 规则](../../java-backend-template/AGENTS.md) 限定认证接口范围，禁止恢复管理控制器。[接口规范](../../java-backend-template/docs/api.md) 要求方法鉴权、业务响应和操作审计 | 认证保留登录、当前用户、退出与改密。只新增应用成员和角色授权两个管理资源及必要选项，归认证基座。示例归 [app-business](../../java-backend-template/app-business/AGENTS.md)。禁止恢复旧 RuoYi 控制器。当前源码有登录审计，未找到规范所述的操作日志注解和切面，必须验证实际落账。 |
| [公共认证契约](../../standards/auth-contract.md) 与 [React 快照](../../react-frontend-template/openapi/openapi.json) | Java 和 Python 共用四个认证端点，登录请求只接受账号密码。Java 独立网页扩展采用 Cookie，API 保留 Bearer。React 从 Java Springdoc 同步类型和快照，Python 本批只删除已取消的接口及字段。 |

## 会话与请求

Java 是唯一登录、授权和撤销方。下表给出 Java 收到的完整路径。Java context-path 已有 `/api`，Controller 映射和 React `apiClient` 调用都省去该前缀。认证成功体直接返回 JSON，204 无正文。

| 方法与路径 | 请求与成功结果 |
| --- | --- |
| `POST /api/auth/login` | 匿名 JSON `{username,password}`。网页 200 `{user,expires_in}` 并设置 Cookie，正文无令牌。API 200 在相同字段上增加 `access_token` 和 `token_type="Bearer"`，不下发 Cookie。 |
| `GET /api/auth/me` | 登录。200 `{user,expires_in}`。增加顶层剩余秒数供刷新后安排复核，不重发 Cookie。 |
| `POST /api/auth/logout` | 无正文。撤销所持该次登录后 204，已失效凭据同样 204。无凭据 401。网页退出同时按原名和 Path 清 Cookie，Bearer 退出不操作 Cookie。 |
| `PUT /api/auth/password` | 登录。JSON `{old_password,new_password}`，旧密码错误 401 `invalid_credentials`，成功 204，不续期。本轮不增加改密页面。 |

`user` 保持 `{id,username,display_name,roles:string[],permissions:string[]}`，id 为稳定正整数，roles 用角色键。`expires_in` 为剩余正整数秒。登录用户名沿用 1–64 字符，开通时按表限 1–30。密码非空白、8–256 字符，复用 BCrypt，开通、改密和登录一致拒绝超过 [72 个 UTF-8 字节](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)的输入，禁止截断。

1. **选择凭据。** 网页登录和所有 Cookie 变更请求带固定自定义头 `X-App-Client: browser`。无该头、无 Origin、无本应用 Cookie 的非浏览器登录才签发 Bearer。登录不接受 Authorization。受保护请求只认本应用 Cookie 或严格的 `Authorization: Bearer <token>` 之一。两者并存、重复凭据或混用浏览器标记与 Bearer 返回 400，不回退、不撤销。单一凭据无效或渠道不匹配为 401，退出按表中幂等语义处理，不得跨渠道撤销。
2. **防护 CSRF。** 网页登录及 Cookie 的 POST、PUT、PATCH、DELETE 在认证和退出过滤器执行副作用前，要求上述头和单一 Origin 精确匹配部署配置的网页源（协议、主机、端口）。缺失、null、跨站、通配来源或伪造转发头均不得放行，返回 403。请求有正文只收 JSON。移除 `ResourcesConfig` 的任意来源放行，不向跨源预检授权。非浏览器纯 Bearer 不要求网页头，不以 Cookie 补身份。GET 不做业务变更。依据见 [OWASP 跨站请求防护](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)。
3. **隔离网页凭据。** 网页登录响应设置 `HttpOnly; SameSite=Lax`，不设 Domain，名称为 `app_session_<应用标识>_<环境>`，应用标识取 `spring.application.name`，Path 为浏览器可见的 API 前缀。生产强制 HTTPS 和 Secure。默认 Max-Age 为签发时剩余秒数，共享终端关闭持久化后省略 Max-Age 和 Expires，交接仍须主动退出。清除时同属性、Max-Age=0。敏感响应 `Cache-Control: no-store`。不把凭据放进脚本、URL、日志、Web Storage 或页面消息。
4. **按次签发。** 复用 `TokenService` 的签名验证和现有 `CacheService`。每次生成新的随机登录标识，签名凭据绑定本应用、环境、渠道和截止时间。缓存以独立标识定位，仅保留成员 id、登录时的 `session_version`、渠道、签发和到期时刻。禁止缓存密码或把旧权限快照作为授权事实。网页换人先成功退出旧登录。若直接带有效旧 Cookie 重新登录，成功签发前撤销原次，失败不展示旧身份。
5. **固定到期。** `expiresAt = issuedAt + TOKEN_EXPIRE_MINUTES × 60 秒`，默认 4320 分钟即 72 小时，正整数，仅影响新登录。签名过期时间、缓存 TTL 和网页剩余秒数由同一截止时刻计算。`now >= expiresAt` 拒绝。删除 `verifyToken` 最后 20 分钟续期和 me 权限变化时的 `refreshToken` 回写。请求不得重建已退出记录。参见 [OWASP 会话绝对期限](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)。
6. **每次复核。** 先验签、渠道、缓存和到期，再从主库取当前成员、有效角色和权限。校验未删除、启用及版本一致后建立本次 Spring Security 主体，me 和 `@PreAuthorize` 消费同一结果。只删当前缓存键即可退出。停用时在同一行原子变更状态并递增版本，重新启用不回退版本。签发必须绑定验密时读取的版本，提交过停用的旧请求不能改用新版本。未命中或被撤销为 401，存储或权限查询异常为 500，禁止把失败当成登出成功。

## 管理与示例 API

复用 [Java 接口规范](../../java-backend-template/docs/api.md) 的 `AjaxResult` 和 `TableDataInfo`。非认证成功均为 HTTP 200，非分页为 `{code:200,msg,data}`，分页为 `{code:200,msg,rows,total}`。分页参数 `pageNum`、`pageSize` 默认 1、10，页码正整数，每页 1–100，按 id 升序。下表权限逐项由服务端校验，路径参数为正整数。

| 方法与路径 | 权限 | 请求 → 返回 data 或 rows 元素 |
| --- | --- | --- |
| `GET /api/admin/members` | `system:user:list` | 分页 → Member |
| `GET /api/admin/members/role-options` | `system:user:list` | 分页 → 可分配的 RoleOption，不返回权限定义 |
| `POST /api/admin/members` | `system:user:add` | `{username,display_name,password,role_ids}` → 新建启用的 Member，初始至少一个角色 |
| `PUT /api/admin/members/{id}/roles` | `system:user:edit` | `{role_ids}` 整组替换 → Member，空数组撤掉全部角色 |
| `PUT /api/admin/members/{id}/status` | `system:user:status` | `{enabled:boolean}` → Member，重复设置同值不再改变版本 |
| `GET /api/admin/roles` | `system:role:list` | 分页 → Role |
| `GET /api/admin/permissions` | `system:role:list` | → `[{code,label}]`，仅可配置的业务权限 |
| `POST /api/admin/roles` | `system:role:add` | `{key,name,permissions}` → Role，创建时可直接配置 |
| `PUT /api/admin/roles/{id}/permissions` | `system:role:edit` | `{permissions}` 整组替换 → Role，空数组清空 |
| `GET /api/business/example` | `business:example:query` | → `{items:[{id,title,description}]}`，示例服务提供少量可替换只读内容，无需业务表 |

- RoleOption 为 `{id,key,name}`。Role 在此基础上增加 `permissions:string[]`、`read_only:boolean`。Member 为 `{id,username,display_name,enabled:boolean,roles:RoleOption[],read_only:boolean}`。这些对象的 id 为正整数，其余标量除布尔值外均为字符串。只接受列出的写字段。用户名、显示名和角色名去首尾空白后 1–30 字符，账号按库精确匹配。角色键匹配 `^[a-z][a-z0-9-]{0,99}$`。写入数组必传、元素不重复，`role_ids` 为最多 100 个有效角色的正整数 id，`permissions` 为业务码字符串数组。密码不回显。
- 服务端目录只开放 `business:example:query`（查看示例业务）。仅预置管理员取得 `*:*:*`，复用既有用户 id 1 和角色 id 1。内置 `admin`、`member-manager`（表中四项 user 权限）、`role-manager`（三项 role 权限）只读。只有预置管理员能分配后两者。任何人不得分配 admin、修改预置管理员、修改自身角色或状态。普通成员管理员不能改动持管理角色的成员。只读标记体现这些目标限制，仍须逐项检查动作权限。角色编辑限普通角色，不接受系统权限、通配符或任意菜单 id。
- 重名按账号或角色键判断。重复创建返回 409，不覆盖。替换以目标行加锁、事务内重查和整组提交为准，后提交覆盖，重复同值幂等。权限改动不改变会话版本。开通或替换遇到非法关联整体回滚。

## 错误与页面行为

| HTTP | 认证 `{error:{code,message,details}}` | 管理与业务 `{code,msg,errorCode}`，code 等于 HTTP |
| --- | --- | --- |
| 400 | `invalid_request` | `COMMON.INVALID_ARGUMENT`，含无效关联和未知业务码 |
| 401 | `invalid_credentials`（含停用账号尝试登录）、`unauthenticated`（登录失效或缺失） | `AUTH.UNAUTHORIZED` |
| 403 | `account_locked`、`permission_denied`（含来源拒绝） | `AUTH.FORBIDDEN`，含越权目标、保留权限或来源拒绝 |
| 404 / 409 | 本批认证无此分支 | `COMMON.NOT_FOUND`（目标不存在） / `COMMON.CONFLICT`（唯一冲突） |
| 500 | `internal_error` | `SYSTEM.INTERNAL_ERROR` |

Java 的 `GlobalExceptionHandler` 目前有直接返回错误对象的分支。对本批路由显式设置 HTTP 状态，覆盖过滤器、方法拒绝、校验和异常。React 在 `api-error.ts` 集中读取两类稳定码，禁止解析提示文字。只对受保护请求的身份失效进入重登，错密留在表单，403 清理对应资源并复核权限，500 或网络异常显示核验失败与重试。

独立应用在启动、恢复焦点、跨标签身份通知、到期和从管理返回时先遮住旧数据并调用 me。通过后再展示 `/app` 或已授权的原业务位置。用户菜单按 list 权限显示 `/admin/members`、`/admin/roles`，按动作权限及目标状态控制操作。只记已注册的站内业务位置，直达管理页返回默认 `/app`。同源标签按应用和环境广播失效或复核通知，不广播身份数据。退出、换人和恢复失败时通过 `auth.subscribe` 通知模块，取消查询、丢弃旧请求回包、清理本人缓存和表单。退出未确认时保持遮挡并允许重试。

## DBA、审计与交付

- 仅维护新环境 [DBA 输入](../../java-backend-template/docs/database/README.md)。`sys_user` 增加 `session_version BIGINT NOT NULL DEFAULT 0`，状态 `0/1` 对应启用/停用。复用 `sys_role`、`sys_menu.perms`、`sys_user_role`、`sys_role_menu` 及现有唯一索引和关联主键。补齐缺少的权限和两组管理角色，复用已有六个 user/role 码，校验预置 id、序列和 `role_sort`。首位管理员由部署方指定，受控注入账号和密码散列，移除固定可用口令。独立 DBA 执行，应用、初始化器、脚本和默认测试均不执行 DDL、迁移或种子。
- 复用 `sys_logininfor` 记录登录结果与退出。管理变更、停用撤销和示例访问用 `sys_oper_log` 最小白名单写入，成功写操作与管理变更同事务，失败及拒绝用独立脱敏事件记录。登录成功以会话确实签发为准。可用请求 ID 串联时间、应用、成员 id、动作、目标、结果和涉及的权限或角色，禁止原始参数、凭据和异常正文。只供运维核对。
- Java 三份标准环境配置和配置绑定统一 `TOKEN_EXPIRE_MINUTES=4320`、`AUTH_COOKIE_PERSISTENT=true`、`AUTH_COOKIE_PATH=/api`。`AUTH_WEB_ORIGINS` 是逗号分隔的精确网页源清单，local/test 默认 `http://127.0.0.1:15010,http://localhost:15010`，生产由部署方提供 HTTPS 源，缺失或非法配置拒绝启动。初始化器对齐应用标识、前端 `PUBLIC_PATH`、外部源及 Cookie Path。部署在 `/orders/` 下时请求 `/orders/api/auth/me`，Cookie Path 为 `/orders/api`，代理送达 Java `/api/auth/me`。保留 Origin、自定义头、Cookie、Set-Cookie、Authorization 和请求 ID。平台仅用 PG 时显式选择 `CACHE_TYPE=database`，无须新增 Redis。
- Java 负责 Springdoc `system` 组，local 导出入口 `/api/v3/api-docs/system`。交付可复现的 JSON，不含运行机器地址。统一以 `/api` 作 server 基址，paths 去掉前缀，含上述 12 条路径的 14 个操作、登录两种互斥响应、Cookie/Bearer 二选一、请求头、错误及 204。退出若保留过滤器须显式补文档。React 单独拥有 `openapi/openapi.json` 与 `src/generated/api/`，显式指定该导出为 `OPENAPI_SOURCE` 后同步和比对。禁止手修生成文件。
- 只部署已审核 DBA 输入对应的新项目。先验库与配置，再联验两端。回退时停用该组合并保留数据交 DBA 处理，禁止重跑初始化或切回旧缓存命名空间复活登录。真实 PG、公司网关及容量均未验证。
