# React + Python 最小设计

**2026-12-27**　PY1 已按评审意见实施，[离线核验记录](python-verification.md)列出交付范围和待联验项。

复用[首批接口、校验和错误表](../foundation-local/design.md)及[Java 事务与授权规则](../../java-backend-template/docs/designs/foundation-local.md)。以[现有快照](../../react-frontend-template/openapi/openapi.json)核对公开字段和操作，Python 保留自己的存储和分层。

## React 实际调用

页面调用 3 项认证、9 项管理和 1 项台账。改密只保留 API。下列差异来自[上轮实测](../foundation-local/python-verification.md)与实施前源码。

| 消费方 | Python 实施前差异与交付要求 |
| --- | --- |
| [认证解析](../../react-frontend-template/src/base/auth/auth-api.ts)、[恢复](../../react-frontend-template/src/base/auth/browser-session.ts) | 当前只签 Bearer，me 缺 `expires_in`，用户多出 `status/dept_id/dept_name`，均与严格解析冲突。登录后立即再查 me。网页两次都只返回 `{user,expires_in}`，秒数为正整数。用户仅有 `id,username,display_name,roles,permissions`。API 登录另含 `access_token,token_type="Bearer"`。 |
| [成员](../../react-frontend-template/src/modules/members/api/members.ts)、[角色](../../react-frontend-template/src/modules/roles/api/roles.ts)、[台账](../../react-frontend-template/src/modules/home/api/ledger.ts) | Python 缺这 10 项。按首批表实现 5 项成员、4 项角色授权和只读示例。HTTP 200，`code:200,msg` 加 `data` 或 `rows,total`。按 id 升序，`pageNum/pageSize` 默认 1/10，角色选项逐页取 100。返回布尔 `enabled/read_only`、角色选项和 `data.items[{id,title,description}]`。权限目录只给 `business:example:query` 和标签。 |
| [请求](../../react-frontend-template/src/shared/api/http-client.ts)、[错误](../../react-frontend-template/src/shared/api/api-error.ts) | 认证参数实际 400、文档自动列 422。仅对这 14 项统一为 400，认证用 `error.{code,message,details}`，管理和台账用 `{code,msg,errorCode}` 且 code 等于 HTTP。错密或停用登录 401 `invalid_credentials`，会话失效 401 `unauthenticated` 或 `AUTH.UNAUTHORIZED`，无权 403、目标缺失 404、重名 409、无法核验 500。保留 local 演示原有 422。 |

## 实现边界

1. 在 [bootstrap](../../python-backend-template/src/app/bootstrap/init_app.py) 装配，沿用 API → AppState → Service/Repository → [外置 SQL](../../python-backend-template/docs/standards/sql-mapper.md)。三环境新增 `AUTH__EXPIRE_MINUTES=4320`、`AUTH__COOKIE_PERSISTENT=true`、`AUTH__COOKIE_PATH=/api`、`AUTH__WEB_ORIGINS`（local/test 为 `http://127.0.0.1:15010,http://localhost:15010`，生产必填 HTTPS）。保持 `APP__API_PREFIX=/api`。网页登录和 Cookie 写入先检查单一精确 Origin 和 `X-App-Client: browser`，不信转发头。登录禁止 Authorization，无 Origin、标记及应用 Cookie 才走 API。检查原始头和同名 Cookie，重复凭据或混用 400，来源不符 403。凭据不能跨渠道使用或撤销。
2. Cookie 为 `app_session_<APP__SERVICE_NAME>_<APP__ENV>`，仅当前主机、HttpOnly、SameSite=Lax，生产 Secure，敏感响应 no-store。持久化时 Max-Age 取剩余秒数，关闭时省略寿命属性。沿用 scrypt 和随机令牌，仅存令牌摘要。登录、开通和改密统一非空白 8–256 字符且至多 72 个 UTF-8 字节。对齐 Java 连续错密锁定（5 次后锁 10 分钟，403 `account_locked`，成功清零），使用数据库原子计数。
3. 原 `sys_login_session` 仅按摘要、撤销和到期查询。补应用、环境、渠道及验密时成员版本，按 UTC 签发时间固定截止（原 7200 秒改为默认 259200 秒）。签发提交前复核有效性，审计后按同一截止计算剩余秒数。me 与受保护请求逐次查有效会话、成员、版本及当前授权，不续期。退出只撤本次，过期仍 204，缺凭据 401，网页同名同路径清除。换人先独立落账旧次实际撤销，新签发失败不复活旧次。停用原子递增 `sys_user.session_version`，启用和改权不增。保留 Python 的 1 启用、0 停用。
4. 只认精确权限及首管 `*:*:*`，去掉现有 `*` 和分段通配放行。权限依赖校验动作，事务内锁目标重查保护范围。仅首管可授两种管理角色，成员管理员不能操作管理成员。创建必选角色，整组替换允许空集，按复合主键处理移除后重授。改密按旧散列、有效状态和版本条件更新。改造当前逐方法提交，变更与成功审计共用一次事务，失败和拒绝独立脱敏记录。沿用[审计样例](../../java-backend-template/docs/api.md#8-操作日志)，可还原实际增减和重复清空。
5. 按[双库规范](../../python-backend-template/docs/standards/database-compatibility-standard.md)更新两套新库结构与种子，补版本、会话、锁定、审计、角色键长度 64→100。DBA 受控注入指定账号及 scrypt 散列，拒绝未替换占位。首管和 admin 角色各为 id 1，校验后续自增、两种只读管理角色、七项管理码及示例权限。应用和工具不得执行 DDL 或种子。

## 并行交接

- **平台协调公共标准与宿主**　[公共契约](../../standards/auth-contract.md)已覆盖 Python、me 剩余秒数、精确授权和两种错误体。React 继续负责共享快照和类型，复验[首批 R09、R10](../foundation-local/review.md)。
- **初始化器**　[组合判断](../../../project-initializer/skills/biz-init/scripts/project_init/plan.py)需核验 Python 的 `wiring.application`，同样指定 backend 为会话与 API 负责方、business 入口。[导出](../../../project-initializer/skills/biz-init/scripts/project_init/exporters/manifest_exporter.py)和[体检](../../../project-initializer/skills/biz-init/scripts/project_init/doctor.py)按上述双下划线键处理路径与前端源，保留项目改名锚点。外部 `/tools/api` 经代理到 15012 的 `/api`，Cookie Path 为 `/tools/api`，根部署为 `/api`。透传来源、标记、凭据、Set-Cookie、请求 ID。生成不安装、不改锁，无助手依赖。
- **后续适配**　复用按次登录记录和当前授权查询。第二批确定服务间协议后另审，当前不给网页加复核字段，不设内部占位路由。
