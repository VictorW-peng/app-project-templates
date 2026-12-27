# J1 Java 实施与离线验证

2026-12-26，在内嵌 app-project-templates 的 master 工作区实施。未切换分支，未暂存或提交。保留两工程 AGENTS.md 与并行工作。未接真实数据库、Redis、代理或外部服务，未启动常驻服务。

## 当前交付 · 仅账号密码登录

本节对应 2026-12-26 用户确认的新版 J1 契约。历史各轮的 15 操作数据仅作追溯，不计入本轮。

- 认证仅保留 POST login、GET me、POST logout 和 PUT password。登录 JSON 只收 `username` 和 `password`。网页成功正文只有 `user` 和 `expires_in`，服务端设置 HttpOnly Cookie。API 另返回 `access_token` 和 `token_type`。公共契约对 Python 仅同步四项和登录字段，Java 网页扩展独立。
- 移除查询映射、匿名放行和跳过鉴权分支、图像与文本生成、校验消费、专用异常及消息、常量、旧模型对应字段、配置绑定、三套标准环境开关、Compose 变量和父 POM 与 app-core 的 Kaptcha 依赖。未找到额外的专用字体或图片文件。检查工程公开入口及脚本，旧名称仅见于验证拒绝旧输入、旧路由不再公开、导出与新环境种子无旧字段的负向测试。保留 getAndDelete 原子操作及其两种缓存测试、失败锁定、来源和渠道限制、固定期限、换人撤销、管理审计和 R01–R05 回归。
- **SQL 单列**。本轮仅从 `docs/database/postgresql-schema-and-seed.template.sql` 移除 `sys_config` 中编号 2 的 `sys.account.captchaEnabled` 种子。其余编号 3–6、序列起点 100、15 张表和首管输入保持原样。未创建或执行迁移，未访问数据库。
- 真实 Springdoc 由 SystemOpenApiTest 通过隔离 MockMvc 请求 GET `/api/v3/api-docs/system`，在 21:08 首次写出新版 `app-server/target/openapi/system.json`，已通知协调者转交 R1。模板标题 `Java Backend Template`，Cookie 名 `app_session_java-backend-template_local`。测试按实际配置校验标题与 Cookie 名。派生工程改写 `app.name`、`spring.application.name` 后必须重新导出并交给前端同步，见[派生指南](../../java-backend-template/docs/project-guide.md)。

### 本轮 Windows 验证

在 Java 工程根用 PowerShell 执行，先改契约、设计及断言，随后修改实现并重跑同一命令。

```powershell
$env:MAVEN_ARGS='--offline --settings .mvn/maven-settings.xml -Dtest=SystemOpenApiTest,SessionSecurityTest,AccessPersistenceTest,AuthControllerContractTest,AuthControllerAdviceTest -Dsurefire.failIfNoSpecifiedTests=false'
./service.ps1 verify
$env:MAVEN_ARGS='--offline --settings .mvn/maven-settings.xml'
./service.ps1 verify
```

- 定向修改前 38 项中 5 项失败。旧查询匿名返回 200，登录夹带旧字段仍为 200，登录响应尚有多余字段，导出仍为 15 个操作，DBA 输入仍含旧开关。清除旧编译产物后定向 35 项全过。删除了三项专测旧功能的测试。匿名旧路径现为 401 且不调用用户目录或缓存。旧字段、额外字段和重复字段返回 400 `invalid_request`。错密与停用返回 401，失败锁定返回 403。成功两渠道按精确字段集合断言。
- 完整 `./service.ps1 verify` 返回 0，Windows 控制及清理契约 21 项通过，Maven 97 项中 91 项通过、0 失败、0 错误，跳过 PostgreSQL 缓存 4 项和 Redis 2 项。最终真实导出为 12 条路径、14 个操作，基址只有 /api，无悬空引用或旧字段。21:10 只读核对时 React 快照尚未与新版导出一致，已留给 R1 同步。
- 子模块根 `python -B -m unittest discover standards/tests -v` 4 项通过。公开说明与脚本、专用依赖和打包类名已检查，未修改其他模板或私有配置。
- 本轮只做离线验证。实际 PostgreSQL、Redis、派生项目改名与导出、网关、浏览器端对端检查交平台，React 同步与生成物由 R1 验证。未运行 Linux、镜像、容量或发布测试。

## 历史记录 · 精简前实施范围

- [最小设计](../../java-backend-template/docs/designs/foundation-local.md)与[公共契约](../../standards/auth-contract.md)先行。Java 五个认证操作、九个授权操作、一个工装台账查询。未新增依赖、运行时、自动 DDL、注册或刷新接口。
- app-core 的 Credential、JwtAuthenticationTokenFilter、SecurityConfig 先验来源和凭据。禁用默认登出过滤器与旧别名，由 AuthController 调用 LogoutSuccessHandlerImpl，撤销成功才清网页 Cookie。TokenService 只在签发时写随机标识，签名绑定应用、环境、渠道和绝对截止时间。
- app-common 的 SysUser、UserDirectory、AccessAudit 与 app-system 的 UserDirectoryImpl、AccessManagementImpl、AccessAuditImpl、SysUserMapper、SysRoleMapper、SysLogininforMapper 和 XML 支撑查询和事务。每次鉴权一条查询复核版本及有效授权。停用原子递增版本。签发沿用验密版本，成功审计前再按版本条件更新成员，更新失败撤销刚签发的凭据。
- app-server 的 AuthController、AccessController、请求和响应模型、SwaggerConfig 与严格 JSON 配置。app-business 的 example 仅返回三条工装记录。改密同事务写入不含散列的成功审计，写入失败不记成功。主库禁用 Druid 慢 SQL 原文，保留统计阈值，认证与缓存 Mapper 限制日志级别。
- [DBA 输入](../../java-backend-template/docs/database/README.md)、标准环境文件、Compose、[API 说明](../../java-backend-template/docs/api.md)、[派生说明](../../java-backend-template/docs/project-guide.md)及工程状态已同步。

## 先失败再修复

Windows PowerShell 7.6.11，JDK 17.0.12、Maven 3.9.9。命令在 Java 工程根运行，指向工程 Maven 配置及本地已有依赖。定向测试在 MAVEN_ARGS 后加 `-Dtest=<测试类名> -Dsurefire.failIfNoSpecifiedTests=false`。

1. AuthControllerContractTest 的新 me 断言在旧实现失败，`$.user.permissions[0]` 缺失，原逻辑用二次查询覆盖请求权限。改为直接消费请求主体和剩余时间。
2. SystemOpenApiTest 初次启动由 Druid 尝试创建数据源，因缺少 JDBC URL 失败。隔离上下文排除两种数据源自动装配后，真实 Springdoc 得到 4 个操作，预期 15。补足接口、响应和鉴权错误 schema 后测试通过。后续核验发现角色数组最小长度需显式声明，已补非空、去重、正数和密码字节数说明。
3. 登录错误用例在独立 MVC 中触发旧 MessageUtils 静态容器依赖，隔离测试替换消息查询，真实过滤链测试导入 SpringUtils。首次全链测试发现 SecurityConfig 与 TokenService 的 Clock 构成循环，改用 filterChain 方法注入，最终 9 项通过。
4. 通过真实签名、可控时钟、实际缓存序列化及模拟存储验证 71 小时、余 1199 秒、余 1 秒、满期、自定义期限、跨渠道、旧记录不回写和版本失效。认证与授权链覆盖验证码单次消费、停用与错密、401/403/500、来源及重复凭据、跨渠道退出、换人、单次退出和注销存储故障。签发末次版本校验失败时不返回凭据并删除缓存。
5. 管理用例覆盖普通管理员隔离、首管与本人保护、保留码、重复关联、空集合、分页 total、审计失败时 Spring 事务代理调用 rollback。Mapper 测试解析 XML、绑定占位符、检查 Druid PostgreSQL 方言及权限种子映射。示例测试验证三条名称、描述、字段白名单和空集合。均未执行 SQL。

## 复现与交接

```powershell
$env:MAVEN_ARGS='--offline --settings .mvn/maven-settings.xml'
./service.ps1 verify
```

- Windows 控制契约 21 项通过，Maven 84 项中 78 项通过、失败 0、错误 0、跳过 6（PostgreSQL 数据库缓存 4 项，Redis 2 项）。完整 verify 含按工程脚本管理的临时控制测试进程。
- 子模块根 `python -B -m unittest discover standards/tests -v` 通过 4 项。Java Markdown 相对链接和限定范围 `git diff --check` 已核验。
- 实际 GET `/api/v3/api-docs/system` 的 MockMvc 响应写入 `java-backend-template/app-server/target/openapi/system.json`，13 条路径、15 个操作，server 仅 `/api`，schema 无悬空引用。已只读比较 React 当时的 `openapi/openapi.json`，与 Java 导出 JSON 解析结果一致。前端生成和构建验收由 R1 记录。保留该导出用于后续对比，其他构建输出已按记录清理。控制测试锁文件已删除。执行策略拦截移除空目录 `java-backend-template/.runtime/windows/`，已确认目录中无文件，保留该空目录及父目录。
- 新派生应用以 `spring.application.name` 决定 Cookie 名和签名应用标识。配置独立 TOKEN_SECRET、CACHE_KEY_PREFIX，单 PG 使用 CACHE_TYPE=database。生产注入准确 HTTPS 网页源，PUBLIC_PATH 为 /orders/ 时设 AUTH_COOKIE_PATH=/orders/api，代理保留 Origin、X-App-Client、Cookie、Set-Cookie、Authorization、X-Request-ID。部署方只在受控 psql 会话提供 first_admin_username 与 first_admin_password_hash。
- 自审完成，待独立评审。真实 PostgreSQL 新库导入、锁与并发、事务持久化、真实缓存和网关审计、浏览器多标签与重启、派生项目 A1–A8 由平台另验。Linux、镜像、容量与发布均未验证。

## 首次评审后修复与交接（2026-12-26）

### 改动与复验依据

- R01。TokenService 只在实际删除成功时返回旧成员 ID，立即写 `sys_logininfor`，之后再签发。按同一请求 ID 查，旧成员为 `logout app=… request=… status=204`，新成员为 `login app=… request=… status=200` 或签发失败时的 `status=500`。表内 `status` 分别为成功 0、失败 1。验密成功后只传数字成员 ID，未验过记为 `-`。错密、缺失会话或并发删除未命中时，换人不写旧成员撤销。缓存和登录审计独立提交，审计库自身不可用时无法保证撤销事件落账。
- R02。AccessManagementImpl 使用锁定成员后读取的原角色，锁定普通角色后读取原权限。按差集升序写 `sys_oper_log.oper_param`，成员用角色 ID，普通角色用权限码。新增以空集为原集。部分替换如 `added=[102] removed=[100]`，首次清空如 `added=[] removed=[101,102]`、`added=[] removed=[business:example:query]`，再次清空为 `added=[] removed=[]`。单行每侧最多 45 项。按应用、请求、操作者、动作和目标合并同一变更的全部行。两侧各 100 个不同的 19 位 ID 时写 3 行，测试逐项还原并校验每行不超 2000 字符。事务代理测试覆盖角色创建、两种清空及第二行审计失败时回滚，不包含数据库实际执行。
- R03。AccessAuditImpl 在登录成功记录写入后、事务提交前检查过期。AuthController 返回前重算剩余秒数，时间不足不发 Cookie 或 Bearer。可控时钟推进 15 秒后 Cookie 和响应均余 259185 秒，跨截止点返回 401。
- R04。改密按有效成员、版本与旧散列条件更新，旧值失效时 401。成功 `password` 的操作上下文改为 `status=204`。验证 SQL 绑定、模拟更新命中一次后未命中、仅成功审计一次以及 HTTP 响应。实际同一旧值并发写入待平台复验。
- R05。最大正 long 的管理目标返回 404 时写完整目标，19 位溢出返回 400 且记录目标为空。R06–R08 按范围保留，未调整全局异常、超长密码提示或异常类型日志。
- 代码涉及 app-common 的 AccessAudit、UserDirectory，app-core 的 Credential、JwtAuthenticationTokenFilter、TokenService，app-server 的 AuthController，app-system 的 AccessAuditImpl、AccessManagementImpl、UserDirectoryImpl 和 SysUserMapper 接口及 XML。对应 5 个测试类、工程 API、设计与状态文档、J1 工单状态同步。未改公开接口、密钥、配置、数据库结构、平台评审或平台验收记录。

### Windows 离线回归

从 Java 工程目录执行。首次 app-core 失败导致 Maven 停止，随后只选 app-server 的四个类复现其余失败。

```powershell
$env:MAVEN_ARGS='--offline --settings .mvn/maven-settings.xml -Dtest=TokenServiceTest,AccessManagementTest,SessionSecurityTest,AccessPersistenceTest,AuthControllerContractTest -Dsurefire.failIfNoSpecifiedTests=false'
./service.ps1 verify
$env:MAVEN_ARGS='--offline --settings .mvn/maven-settings.xml -Dtest=AccessManagementTest,SessionSecurityTest,AccessPersistenceTest,AuthControllerContractTest -Dsurefire.failIfNoSpecifiedTests=false'
./service.ps1 verify
```

- 修改前 app-core 4 项中 1 项失败，删除未命中仍返回 8。app-server 40 项中 10 项失败。两次换人仅有新登录，缺旧登录撤销。原授权输出仅为新集合，100 个 19 位 ID 的长度为 2100。慢审计仍返回 259200 秒，改密成功审计仍为 200，最大正 long 拒绝缺目标记录。
- 修复后首轮定向回归剩 1 项失败，原控制器测试的签发替身未提供到期时间，返回 500。补齐测试数据和过期、后续审计行回滚检查，重跑上述五类，app-core 4 项与 app-server 41 项全部通过。子模块根 `python -B -m unittest discover standards/tests -v` 4 项通过。
- 最终恢复 `$env:MAVEN_ARGS='--offline --settings .mvn/maven-settings.xml'`，执行 `./service.ps1 verify` 返回 0。Windows 生命周期与清理测试 21 项通过，Maven 96 项中 90 项通过，失败 0、错误 0，跳过 PostgreSQL 缓存 4 项和 Redis 2 项。隔离 Springdoc 的 SystemOpenApiTest 重新写出 `app-server/target/openapi/system.json`。按 JSON 对比 React 快照一致，13 个路径、15 个操作、单一 /api 基址，无悬空引用。仅保留该真实导出，已清理本轮生成的其余构建产物和零字节控制锁。原有空运行目录保留。
- 自审核对实际删除判定、验密前后主体来源、同请求关联、角色与权限差集、分页长度上限、成功写入事务、改密 SQL 条件、脱敏和公开接口。实际 PostgreSQL 落账、故障回滚、并发改密和派生应用验收由平台在授权环境复验。未运行真实缓存、浏览器、网关、Linux、镜像、容量或发布测试。未暂存、提交或推送。
