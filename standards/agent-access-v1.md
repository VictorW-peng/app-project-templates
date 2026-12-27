# Agent 访问应用 v1

[共用 JSON 向量](agent-access-v1.json)中，前三个键对应内部操作，每组数组依次为请求体与 HTTP 200 响应体。`targets` 中每组为 decide 的 target 与成功响应。`errors` 中每组为 HTTP 状态与错误正文。示例中的标识仅用于测试。

## 边界

只从绑定的 Agent 服务向固定应用源发 POST `/api/internal/agent/v1/{resolve,decide,tooling/in-use}`，Content-Type 为 application/json。每次发送唯一的 `X-Agent-Service-Token` 及请求 ID。每应用每环境独立注入 `AGENT_BRIDGE_TOKEN`，不得与 JWT 或 MCP 共用。生产使用受控内网 HTTPS。网关隔离内部路径与服务头，不重定向、不缓存。默认 `AGENT_BRIDGE_ENABLED=false`。双方 APP_ENV 相同。Agent 对照当前运行域核验内部 AccessTarget.app_id 后才用显式 AGENT_ID 作为外部 app_id，应用端精确匹配 AGENT_BRIDGE_APP_ID。外部绑定不接受用户、模型或业务参数指定。

## 按一次登录复核

1. resolve 仅转送本应用 Cookie 或单一 Authorization Bearer，保留原 Origin、X-App-Client 和真实大写方法。GET 含 SSE 允许省略来源。Cookie 写入按[认证契约](auth-contract.md)要求准确来源和网页头。只返回十进制成员标识和该次登录引用。
2. decide 和 tooling/in-use 仅使用服务鉴别和样例字段，不携带用户凭据。按应用、环境和引用查原登录，校验成员匹配、启用、版本与严格未到期，重读权限。不按用户换用其他登录，不续期，不缓存决定。退出、切号或停用后原引用不可复活。
3. app 仅要求有效成员。agent 另需 `business:agent:use`。tool 和 reuse 还需 `business:example:query`，逐字段匹配样例来源、model 发起方和范围。tool 要求空参数对象。reuse 由 Agent 先核本人历史归属，携带原运行和当前运行标识。未列出的目标与额外参数一律拒绝。
4. 仅 tool 成功授予 `tooling:in-use:v1`。查询取数前再次独立核验原登录、两权和范围，仅将状态为在用的工装投影为 id 与 name。只有成功空集才代表没有在用项。禁止记录用户凭据、服务头、引用、正文、完整 URL 或台账数据，引用不得进模型、公开响应或历史。

## 失败

| HTTP | code | 处理 |
| --- | --- | --- |
| 400 | invalid_request | 请求结构错误、重复或混用凭据。入口保留 400 |
| 401 | unauthenticated | 原登录缺失、失效或不匹配。首次未登录，后续停止 |
| 403 | origin_denied | 来源或网页标记错误。入口保留 403 |
| 403 | access_denied | 权限、目标、来源三元组或范围不允许。拒绝访问 |
| 403 | service_denied | 服务鉴别或绑定失败。Agent 对用户返回 503 |
| 503 | access_unavailable | 无法核验。与超时和协议异常一样，Agent 返回 503 |

运行中失去准入或无法复核即停止受限交付。不得降级、换登录、重放或伪造空结果。
