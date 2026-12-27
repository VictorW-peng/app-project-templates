# PY2 · 用 Python 原登录复核助手和在用工装查询

**已实施并完成 Windows 离线验收。** 见[PY2 验证记录](../python-agent-verification.md)。 [PY1](01-python.md) 已有[离线记录](../python-verification.md)。由同一位 Python 负责人交回 PY1 后串行实施，只改 `python-backend-template/`。保留[独立应用 P1–P5](../spec.md)，按[认证契约](../../../standards/auth-contract.md)、[Agent v1](../../../standards/agent-access-v1.md) 和[共用向量](../../../standards/agent-access-v1.json)对齐 [Java J2](../../../java-backend-template/docs/designs/foundation-agent.md)。不增服务、用户凭据、公开操作或业务写入。

## 最小接口比对

内部只收 `POST /api/internal/agent/v1/` 下的三个 JSON 操作。每次先验唯一 `X-Agent-Service-Token`、固定应用绑定，关联 `X-Request-ID`。独立映射 v1 的六种错误，不套用 [ApplicationRoute](../../../python-backend-template/src/app/api/application_route.py) 的公开错误体、默认 422 或统一 500。禁止查询串、重定向和缓存。

| 操作 | PY1 现状与 PY2 最小改动 |
| --- | --- |
| `resolve` | [凭据选择](../../../python-backend-template/src/app/system/dependencies.py) 依赖实际 HTTP 方法。改为可传受信的原方法，不能把内部 POST 当网页写请求。仅接应用 Cookie 或单一 Bearer。GET/SSE 可无 Origin，传入时必须唯一且可信，Cookie 写入另需 `X-App-Client: browser`。按原渠道和摘要认证，返回十进制字符串 `user_id` 与该次 `session_ref`。 |
| `decide` | [AuthService](../../../python-backend-template/src/app/system/service.py) 目前只按 token 摘要查登录。按下文引用复核后，`app` 要求有效成员，`agent` 加 `business:agent:use`，`tool/reuse` 再加 `business:example:query`。逐字段核对向量的来源、发起方、运行标识、空参数或原范围。仅 tool 返回 `scope_ref=tooling:in-use:v1`，未知目标拒绝。 |
| `tooling/in-use` | [网页台账](../../../python-backend-template/src/app/api/example.py) 目前直接拼展示串。提取一份结构化工装列表供两端投影，网页仍返回 id、title、description。取数前独立重验原登录、两权和范围，按状态「在用」只返回 `items[{id,name}]`。不解析展示串，不复制清单。 |

## 实施顺序与文件

1. **一个会话字段。** [登录表](../../../python-backend-template/docs/database/system-management-schema-contract.md)只有自增主键和 `token_hash` 可定位一次登录。建议首建库前由 PY1 原负责人纳入 `sys_login_session.session_ref`（独立随机 UUIDv4 字符串，36 字符，非空唯一）。`src/app/system/service.py` 签发时生成并同事务写入，关闭助手也保留。追加时在用登录已有引用，不必暴露摘要或回填。若 PY1 已交回，归 PY2 补齐。更新 `docs/database/` 双库结构、契约与种子。已建库追加由 DBA 单独审核字段、逐行独立赋值和权限增量，禁止自动执行。
2. **按次复核。** 以下源码相对 `src/app/`。`sql/system/auth_{create,find}_session{,.oracle}.sql` 写入、读回引用，新增按引用查询及 `system/repository.py` 方法。共用应用、环境、未撤销、成员启用且未删除、版本相等和 UTC 到期检查，匹配本人并重读权限。后两项操作拒收 Cookie/Bearer，禁止按成员找最近登录或把引用当登录凭据。Agent 无会话库访问权。
3. **接入与授权。** `core/config.py`、标准环境模板与 `compose.yaml` 对接 v1 原名配置。`bootstrap/{init_app,state}.py` 仅开启时挂载 `api/agent_access.py`，隐藏于 OpenAPI。`system/agent_access.py` 复用现有事务和审计。`system/management.py` 的 `permissions`、`_grant_ids` 共用业务白名单与有效菜单交集，开启才加「使用助手」。支持空集、多选和整组替换，拒绝重复、未知、管理、通配，保留首管保护，不给现有角色补权。同步 `docs/guide.md` 和 `docs/docs/STATUS.md`。

## 跨仓交接

- **初始化器** 默认 `AGENT_BRIDGE_ENABLED=false`，无密钥要求、内部路由或助手目录项。新建或追加 Agent（含仅 API）时，应用端 `AGENT_BRIDGE_APP_ID` 等于显式 `AGENT_ID`，按应用和环境注入独立 `AGENT_BRIDGE_TOKEN`，缺配拒启。Agent 端 `APP_ENV` 对齐 `APP__ENV`，`AGENT_BRIDGE_COOKIE_NAME` 对齐 `app_session_<APP__SERVICE_NAME>_<APP__ENV>`，`AGENT_BRIDGE_BASE_URL` 指向固定后端源（本机 15012）。根和 `/tools/` 下助手代理优先，网页隔离内部路径、服务头和 MCP。
- **Agent** 先核对 `AccessTarget.app_id` 属于 `service_identity()` 派生的运行域，再由适配器用显式 `AGENT_ID` 发外部 `app_id`，用户、模型和调用参数不能覆盖。后续轻量应用只复用凭据解析、原登录复核、权限判定与审计的行为及用例，服务内调用，不依赖外部 Python 或台账。

## 离线验收

- [x] **R05 原登录与授权一致性**　同一条 SQL 复核原登录、成员和有效权限。退出后再授台账权，已暂停的 tool、reuse 与在用工装查询均返回 401，不取数、不记成功。见[交错复验](../python-agent-verification.md#r05-原登录与授权一致性)。

- [x] 先在 `tests-template/` 直接读取公共 JSON，比对 3 组报文、4 类目标和 6 种错误。`tests/integration/test_agent_access.py` 用 TestClient、`tests/system_store.py` 和受控时钟覆盖两渠道、混用、来源、服务身份及绑定错误。开关两态的公开导出仍为 12 路径、14 操作，无内部字段。派生测试不依赖模板仓。
- [x] 同一成员 A/B 两次登录引用不同，同次解析稳定。丢弃用户凭据后按原引用复核。引用不能登录，退出或换号只撤 A，重登不能接管 A。停用再启用旧引用仍无效。默认 72 小时和短期限均测到期前一秒与到期点，不续期。
- [x] 测两权四组合、整组授权失败回滚、决定后撤权再取数及复用拒绝。替换工装和空列表，只有成功空集表示没有在用项。成功和拒绝沿用 J2 的 `agent:resolve`、`agent:decide`、`agent:tooling/in-use`，只记应用、环境、时间、已核主体、动作、结果、请求和可用的 `run_id/invocation_id`。禁止凭据、摘要、引用、正文、完整 URL 和台账入日志。核验或成功审计异常返回 503，不交付数据。
- [x] 在 Python 工程按 [Windows 指南](../../../python-backend-template/scripts/windows/README.md)运行 `.\.venv-windows\Scripts\python.exe -m pytest tests/integration/test_agent_access.py tests/integration/test_auth_api.py tests/unit/test_system_database.py tests/unit/test_openapi_export.py -q`、`.\service.ps1 verify`。双库只离线核对 SQL 与 DBA 输入。PostgreSQL 固定 `app` schema，后续仅平台可在获准独立空库实测，不能借用 Java 随机 schema。Oracle、真实代理、模型和派生联验另记。
