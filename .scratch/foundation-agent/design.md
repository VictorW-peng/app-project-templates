# 应用与 Agent 的最小对接约定

2026-12-27 平台确认 Java、Agent 和后续 Python 采用下列 v1 约定。保留[四项公共认证](../../standards/auth-contract.md)、九项管理和 `GET /api/business/example`。`/api/auth/me` 继续供网页恢复，没有复核原登录所需的引用。所有内部操作独立于网页 OpenAPI。

## 传输与共用样例

Agent 向应用固定源 `AGENT_BRIDGE_BASE_URL` 发送 `POST /api/internal/agent/v1/{resolve,decide,tooling/in-use}`，`Content-Type: application/json`，透传或生成 `X-Request-ID`，禁止缓存和重定向。下列每组依次为请求体和 HTTP 200 响应体。标识符仅作测试数据。

```json
{
  "resolve": [
    {"app_id":"tools-agent","method":"GET"},
    {"user_id":"42","session_ref":"12345678-1234-4234-8234-123456789abc"}
  ],
  "decide": [
    {"app_id":"tools-agent","user_id":"42","session_ref":"12345678-1234-4234-8234-123456789abc","target":{"kind":"tool","source":["local","app.business.tooling","list_in_use_tooling"],"initiator":"model","arguments":{},"run_id":"r1"}},
    {"allowed":true,"scope_ref":"tooling:in-use:v1"}
  ],
  "tooling/in-use": [
    {"app_id":"tools-agent","user_id":"42","session_ref":"12345678-1234-4234-8234-123456789abc","scope_ref":"tooling:in-use:v1","run_id":"r1","invocation_id":"i1"},
    {"items":[{"id":1,"name":"晶圆载具定位治具"}]}
  ]
}
```

- **绑定** 应用默认 `AGENT_BRIDGE_ENABLED=false`，此时内部路径关闭。开启时 `AGENT_BRIDGE_APP_ID` 等于 Agent 的显式 `AGENT_ID`。这是服务间传输的 `app_id`。Agent 的 `AccessTarget.app_id` 是运行域内部编号，按[应用标识映射](../../../agent-service-template/.scratch/foundation-agent/design.md#应用标识映射)检查后再转换。两端同一 `APP_ENV`（local/test/production），每应用、环境独立注入 `AGENT_BRIDGE_TOKEN`。每次先核验唯一 `X-Agent-Service-Token` 和绑定的 app_id。缺配不能启用，不复用 JWT 或 MCP 密钥。生产仅内网 HTTPS，本机替身可用回环 HTTP。Agent 固定 `AGENT_AUTH_MODE=required`。
- **首次解析** 每次受保护的 HTTP 请求由 Agent 从实际请求取大写 `method`，只向 resolve 转送目标 Cookie（`AGENT_BRIDGE_COOKIE_NAME` 对齐 `SessionProperties.cookieName()`）或原 `Authorization: Bearer …`，保留原 `Origin` 和 `X-App-Client`。重复、混用拒绝，不转其他 Cookie 或网页自报身份。按原方法复用 [Credential](../../java-backend-template/app-core/src/main/java/com/app/core/security/filter/Credential.java) 校验，GET/SSE 可无 Origin，Cookie 变更请求必须命中 `AUTH_WEB_ORIGINS` 且 `X-App-Client: browser`。Agent 在处理变更前拒绝来源错误。内部 POST 不得把正常 GET 当成网页写入。
- **后续复核** resolve 从[已验证登录](../../java-backend-template/app-core/src/main/java/com/app/core/web/service/TokenService.java)取稳定成员 ID 的十进制字符串和已验签的随机登录 ID（Java JWT 的 `jti`）。Agent 映射成 `Login(principal=Principal(user_id=…), session_ref=…)`，缺引用拒绝，不留用户凭据。decide 和查询只收服务认证及样例字段，拒绝用户凭据。每次按本应用、环境、引用查原登录，校验成员匹配、启用、版本、`now < expiresAt`，重读当前授权。引用不能用于登录、公开 API 或单独查数。禁止按用户找最近登录、缓存准入或续期。

## 决策与失效

沿用 [AccessPolicy](../../../agent-service-template/docs/business-agent.md#接入已有登录和权限) 和 [RunAccess](../../../agent-service-template/backend/app/framework/runtime/run_access.py)。外层 `app_id` 来自可信配置，应用后端按当前部署的外部标识精确比对。只传下表判定字段，拒绝未知能力、额外业务参数及未经支持的对象范围。

| decide 的 target | 原登录有效后的附加检查 | 200 结果 |
| --- | --- | --- |
| `{"kind":"app"}` | 当前应用成员 | `{"allowed":true}` |
| `{"kind":"agent"}` | 加 `business:agent:use` | 同上 |
| `tool` | 样例中的本地函数三元组、model、无参，须有助手权及 `business:example:query` | 样例中的非公开范围 |
| `reuse` | `source` 在原三元组前加 `"tool"`，携带 `initiator`、`run_id`、`origin_run_id` 和原 `scope_ref`。Agent 校验本人历史及来源，应用重验两权和范围 | `{"allowed":true}` |

仅工具允许时由适配器将原引用经 `Permit(scope_ref=…, delegation=login.session_ref)` 传给本次本地函数。函数从 `current_tool_principal()`、`current_delegation()`、`current_tool_call()` 组装查询，缺项拒绝。应用在取数前独立重验原登录、两权和固定范围，按 `ExampleService.list()` 的结构化 `Tooling.status` 筛「在用」，只投影 id、name。无需另发用户令牌，不解析展示串，不向模型提供引用。管理始终留在管理区，未来显式开放写操作仍走既有逐次确认、发出前复核和审计。

| 内部失败，正文形如 `{"error":{"code":"access_denied"}}` | Agent 行为 |
| --- | --- |
| 400 `invalid_request`、403 `origin_denied` | 重复或混用凭据、来源错误在 Agent 入口保留对应状态。现有 resolve 把 `PermissionError` 当作 401，须在该映射前处理 |
| 401 `unauthenticated` | resolve 返回 `None`，网页 401。后续原登录失效按明确拒绝停止，绝不换用新登录 |
| 403 `access_denied` | decide 返回 `None`，准入拒绝 403。首次工具拒绝无数据，已用范围失效终止运行 |
| 403 `service_denied`（服务认证或应用绑定失败）、503 `access_unavailable`、协议不符或超时 | 无法核验，Agent 503，禁止降级、重放或返回空集 |

默认固定 72 小时，退出或切号撤销该次登录，停用递增成员版本撤销全部。撤销提交或到期后的下一次检查必须拒绝。运行与订阅沿用 `AGENT_ACCESS_RECHECK_SECONDS=15`、`AGENT_ACCESS_TIMEOUT_SECONDS=5`，另在派发前、交付前和历史复用时复核。历史按应用和成员归属，原运行与待确认项绑定原登录。审计关联请求 ID、应用、成员、动作、结果、时间及可得的 `run_id/invocation_id`，禁止记录凭据、引用、完整 URL、请求正文和台账内容。

## 宿主与装配

按[宿主契约](../../react-frontend-template/docs/host-contract.md)扩展 `AppModule` 可选业务槽，注册表为唯一装配点。宿主提供权限、同源 API 基址和身份失效通知。初始化器生成的 Agent 模块复用[现成入口](../../../agent-service-template/docs/current/web-chat.md)和同一绑定。网页 `<base>api/agent/` 优先转到 Agent `/api/`，内部路径、MCP 和服务认证头在通用代理前隔离。

应用仓交付 `combinations/react-agent/{package.json,package-lock.json}` 完整配对，独立于无聊天宿主。Agent 仓维护 `frontend-module/` 及[依赖依据](../../../agent-service-template/test-host/package.json)。[初始化器](../../../project-initializer/skills/biz-init/scripts/project_init/wiring.py)按入口选取资产、复写项目身份并注册，详见 [R2](issues/02-react.md)。仅 API 仍配置受保护的 Agent 服务与代理。

### 交互与验收补充

- [原型](prototype.html)中的深色控制条只用于演示。正式应用保留浅色台账、按需打开的右侧助手和当前地址。业务页的助手入口独立于台账查询权，撤台账权后仍可回看本人已交付的内容。收起、再开、按 Esc 和焦点归还不重提问题。助手侧栏避开顶栏与用户菜单。
- 首次打开才启动聊天请求。切换登录前先清除旧绑定，401 触发宿主复核，同一成员新登录也须清除旧聊天状态。窗口聚焦复核通过且身份和权限均未发生变化时，保留尚未提交的编辑与流式对话。不能确认身份或发生变更时优先隔离旧内容。
- 普通及仅 API 组合的入口、最大分块与总量上限保持 250000、550000 和 1300000 字节。接入真实聊天模块后，首屏静态依赖实测 775482 字节，全部脚本 4458104 字节，其中 Mermaid 依赖图约 337 万字节。仅在带聊天界面的组合中，对能通过构建清单证明只属于异步渲染器的代码独立检查，总量上限 3700000、单块 750000 字节。首屏、共享依赖和其他脚本继续遵循原上限。按实际清单复验，保留全包总量报告。
