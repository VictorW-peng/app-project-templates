# 应用认证契约 v1

本契约约定 Java Spring Boot 和 Python FastAPI 应用后端向同一 React 宿主提供的登录行为。两端可使用不同的凭据格式和存储方式。支持情况以各模板的接口导出和实际验证为准。

## 原则

- 业务 API 统一挂 `/api` 前缀，认证端点为 `/api/auth/*`；健康检查、指标不挂业务前缀。
- 认证端点共四个。仅 login 匿名。网页使用同源 HttpOnly Cookie，API 客户端使用 `Authorization: Bearer <token>`。一次请求只使用一个渠道。
- 密码哈希算法、令牌格式、会话存储由各后端自决，不出现在契约中。
- 不提供注册与刷新令牌；令牌过期后客户端重新登录。

## 端点

### POST /api/auth/login

匿名访问。只接受下列两个必填 JSON 字段，多余字段按 400 `invalid_request` 处理。密码非空白，8–256 个字符，最多 72 个 UTF-8 字节。开通账号及设置新密码时使用相同约束。

```json
{ "username": "string(1-64)", "password": "string(8-256)" }
```

API 登录成功返回 200。

```json
{
  "access_token": "string",
  "token_type": "Bearer",
  "expires_in": 259200,
  "user": {
    "id": 1, "username": "admin", "display_name": "管理员",
    "roles": ["admin"], "permissions": ["*:*:*"]
  }
}
```

`expires_in` 是服务端返回时距离本次登录截止的正整数秒数。应用可配置有效期，默认从登录成功起固定 72 小时。复核、业务访问、订阅和后台任务都不续期。网页登录成功正文只含 `user` 和 `expires_in`，凭据通过 `Set-Cookie` 签发。API 登录成功不写 Cookie。

### GET /api/auth/me

对当前登录重新核验成员状态、登录有效性和当前权限。网页与 API 的成功响应字段相同。

```json
{ "user": { "id": 1, "username": "admin", "display_name": "管理员", "roles": ["admin"], "permissions": ["*:*:*"] }, "expires_in": 258900 }
```

`PermissionUser` 字段固定为 `id`、`username`、`display_name`、`roles[]`、`permissions[]`；后端不得加入令牌、密码、内部状态等字段。

**长任务复核**需识别一次具体登录。`me` 只返回当次请求的身份与权限。Agent 的后续复核走[受信任的服务间契约](agent-access-v1.md)，使用非凭据登录引用，不留存用户 Cookie 或 Bearer，也不能只按用户编号放行。无法复核时停止相应操作。

### POST /api/auth/logout

仅撤销本次登录。已失效的凭据同样返回 204，无正文。缺少凭据返回 401。网页退出成功时按原名和路径清 Cookie。成员停用时撤销其全部登录，重新启用不恢复原登录。

### PUT /api/auth/password

登录面。修改当前用户密码。请求体：

```json
{ "old_password": "string", "new_password": "string(8-256)" }
```

成功返回 204；`old_password` 校验失败返回 401 `invalid_credentials`。

## 错误契约

认证端点的错误统一为 HTTP 状态码 + 稳定错误码：

```json
{ "error": { "code": "invalid_credentials", "message": "用户名或密码不正确。", "details": null } }
```

| 状态码 | 错误码 | 语义 |
| --- | --- | --- |
| 400 | `invalid_request` | 参数校验失败 |
| 401 | `invalid_credentials` | 用户名或密码错误，密码修改时旧密码不正确 |
| 401 | `unauthenticated` | 未携带令牌或令牌已失效 |
| 403 | `permission_denied` | 已认证但无权执行 |
| 403 | `account_locked` | 连续失败触发锁定或命中 IP 黑名单 |
| 500 | `internal_error` | 未分类服务端错误，不泄露内部细节 |

应用成员管理、角色管理和台账使用业务错误体 `{code,msg,errorCode}`，其中 `code` 等于 HTTP 状态码。上述操作及四个认证操作的参数错误统一返回 400，OpenAPI 与实际行为一致。其余业务接口按各自规范。

## 权限词表

- `roles[]`：角色键，小写，如 `admin`。
- `permissions[]` 按完整权限码精确匹配，例如 `business:example:query`。不接受单个星号或部分段通配。
- `*:*:*` 表示全部权限，超级管理员必须拥有该权限码。
- 前端守卫只做界面裁剪，访问控制以后端校验为准。

两后端的种子数据必须保证 `admin` 角色关联 `*:*:*` 权限（Java 在管理员分支显式赋予；Python 通过种子权限行提供）。

## 验证要求

- 两个后端都应验证四个操作及登录请求与响应的准确字段、参数无效 400 `invalid_request`、错误凭据 401 `invalid_credentials`、me 形状、logout 204 与改密 401/204。
- 接口变化必须同步本契约与两侧 OpenAPI 快照；契约测试先红后绿。

## 版本

- v1（2026-12）统一 `/api/auth/*` 四个端点、账号密码登录和错误形态。

## 独立网页会话

网页登录和使用 Cookie 的写操作要求 `X-App-Client: browser` 以及与配置精确匹配的单个 Origin。签发仅当前主机有效的 HttpOnly、SameSite=Lax Cookie，路径为站点前缀下的 `api`，例如 `/api`、`/tools/api`。生产强制 HTTPS 和 Secure。默认持久化时间取本次登录的剩余秒数，共享终端可关闭跨重启保留。API 登录不携带网页标记、Origin 或应用 Cookie。两种登录均禁止携带 Authorization。

- 每次只接受一个本应用 Cookie 或一个严格的 Bearer。重复、混合或 Bearer 加网页标记返回 400 invalid_request，来源拒绝为 403 permission_denied，渠道不符或失效为 401 unauthenticated，存储失败为 500 internal_error。敏感响应 no-store。
- 首次打开、刷新或重新打开页面时先请求 me，核验通过后显示业务内容。权限变化只影响对应资源，后端对每次访问重新授权。
- 验证样例可分别以网页头和纯 API 登录同一账号，确认仅 API 正文有 access_token，仅网页有 Set-Cookie。网页退出后 API 的 me 仍为 200。撤销业务权限后直接请求业务应为 403，停用再启用后旧 API 的 me 应为 401。跨站或缺头的网页退出应为 403 且旧登录仍有效。
