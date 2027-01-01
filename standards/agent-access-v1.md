# Agent 访问应用契约 v1

本契约规定独立部署的 Agent 服务如何向所属应用后端发起受保护的服务间请求，完成身份解析、实时权限复核以及受限业务数据查询。

配套的请求与响应样例定义在 [共用 JSON 向量](agent-access-v1.json) 中：
- 前三个键（`resolve`、`decide`、`tooling/in-use`）分别对应三个内部端点，每组数组依次为请求体与 HTTP 200 响应体；
- `targets` 列出 `decide` 支持的四类 `target`（`app`、`agent`、`tool`、`reuse`）及其成功响应；
- `errors` 列出全部错误场景的 HTTP 状态码与错误响应体。

向量中的标识与数据仅用于契约测试。网页会话与用户认证细节见 [认证契约](auth-contract.md)。

## 1. 服务间调用边界

- **端点与方法**：仅允许已绑定的 Agent 服务向固定应用后端源发送 `POST` 请求，路径限定为：
  - `/api/internal/agent/v1/resolve`
  - `/api/internal/agent/v1/decide`
  - `/api/internal/agent/v1/tooling/in-use`
- **调用方请求头** 每次发送 `Content-Type: application/json`，并各提供一个 `X-Agent-Service-Token` 与 `X-Request-ID`。追踪 ID 限 1–64 个英文字母、数字、点、下划线或连字符，禁止使用凭据或登录引用。
- **接收方校验** 每次严格校验服务令牌的唯一性与值，缺失、重复或不匹配即拒绝。追踪 ID 仅用于关联请求，缺失、重复、格式非法或与凭据相同时由接收方生成替代 ID。替换追踪 ID 不会放宽服务鉴别。
- **令牌与环境隔离**：
  - `AGENT_BRIDGE_ENABLED` 默认关闭（`false`）。
  - 每个应用、每个环境独立注入专属的 `AGENT_BRIDGE_TOKEN`，禁止与 JWT 签名密钥或 MCP 令牌共用。
  - 应用端与 Agent 端的 `APP_ENV` 必须一致。
  - Agent 在转发前先对照当前运行域核验内部 `AccessTarget.app_id`，再以显式部署配置 `AGENT_ID` 作为外部 `app_id` 发送；应用端将其与 `AGENT_BRIDGE_APP_ID` 精确匹配。外部绑定不接受用户输入、模型输出或业务参数覆盖。
- **网络与网关隔离**：生产环境必须通过受控内网 HTTPS 通信。对外网关与前端代理必须拦截 `/api/internal/*` 路径并剥离 `X-Agent-Service-Token` 请求头，且不得对内部调用执行重定向或响应缓存。

## 2. 端点与按次登录复核规则

### 2.1 `POST /api/internal/agent/v1/resolve`（会话解析）

用于首次入口请求时将用户凭据解析为本次登录的非凭据引用：

1. Agent 仅转发本应用的单个会话 Cookie 或单一 `Authorization: Bearer <token>`，不得混用或重复传递凭据；同时透传原始 `Origin`、`X-App-Client` 和原始大写 HTTP 方法（`GET` 含 SSE 场景允许省略 `Origin`）。
2. 通过 Cookie 发起写操作时，应用端按 [认证契约](auth-contract.md) 校验精确的 `Origin` 白名单与浏览器标记头（`X-App-Client: browser`）。
3. 校验通过后，仅返回十进制字符串形式的成员 ID（`user_id`）和代表本次具体登录的非凭据引用（`session_ref`）。

### 2.2 `POST /api/internal/agent/v1/decide`（权限与目标复核）

用于在会话存续期间或工具调用前实时复核准入资格：

1. 按上述公共要求发送服务鉴别和追踪请求头，正文只含 `app_id`、`user_id`、`session_ref` 和 `target`。**严禁留存或传递用户 Cookie / Bearer 凭据**。
2. 应用端按应用、环境和 `session_ref` 查询原登录记录，严格核验成员 ID 匹配、成员处于启用状态、会话版本一致且未超过固定到期时间，并实时重读该成员当前权限。
3. 复核绝不按用户 ID 切换或借用其他登录记录，不对原登录续期，也不缓存授权决定；用户退出、切换账号或被停用后，原 `session_ref` 永久失效且不可复活。
4. 按 `target.kind` 执行分级授权校验（未列出的目标类型及额外未声明参数一律拒绝）：
   - `app`：仅要求原登录与成员有效；
   - `agent`：除有效登录外，还须拥有 `business:agent:use` 权限；
   - `tool`：还须拥有 `business:example:query` 权限，逐字段精确匹配样例 `source`、`initiator: "model"` 与运行范围，且 `arguments` 必须为空对象 `{}`；通过后授予 `scope_ref: "tooling:in-use:v1"`；
   - `reuse`：需由 Agent 先确认历史运行归属当前用户本人，再携带 `origin_run_id`、`run_id` 与 `scope_ref` 请求复核，同样校验 `business:agent:use`、`business:example:query` 及字段精确匹配。

### 2.3 `POST /api/internal/agent/v1/tooling/in-use`（受限数据查询）

1. 仅接受经 `decide`（`kind: "tool"`）授权获得的 `scope_ref: "tooling:in-use:v1"`。
2. 取数前再次独立核验服务鉴别、原登录有效性、`business:agent:use` 与 `business:example:query` 两项权限及请求范围。
3. 仅查询状态为“在用”的工装记录，并投影为 `id` 与 `name` 两项字段返回。只有请求成功且 `items` 为空数组时，才代表当前没有在用工装。

### 2.4 敏感信息保护

严禁在日志中记录用户凭据、服务鉴别头、`session_ref`、请求/响应正文、完整 URL 或业务台账数据；`session_ref` 不得传入模型上下文、公开 HTTP 响应或持久化对话历史。

## 3. 错误契约与失败处理

| HTTP | code | 处理 |
| --- | --- | --- |
| 400 | invalid_request | 请求结构错误、重复或混用凭据。入口保留 400 |
| 401 | unauthenticated | 原登录缺失、失效或不匹配。首次未登录，后续停止 |
| 403 | origin_denied | 来源或网页标记错误。入口保留 403 |
| 403 | access_denied | 权限、目标、来源三元组或范围不允许。拒绝访问 |
| 403 | service_denied | 服务鉴别或绑定失败。Agent 对用户返回 503 |
| 503 | access_unavailable | 无法核验。与超时和协议异常一样，Agent 返回 503 |

在任务执行或流式输出过程中，一旦失去准入资格或无法完成复核，必须立即停止受限内容交付；严禁降级放行、切换登录、重放旧结果或伪造空结果。
