# 应用认证契约 v1

本契约约束本仓库两套应用后端模板（Java Spring Boot、Python FastAPI）对外的认证接口。前端基座与嵌入 agent 等内部服务只依赖本契约，不感知令牌实现。两个后端的实现可以是 JWT 或服务端会话令牌，但接口路径、请求响应形状、错误形态和状态码语义必须一致。

## 原则

- 业务 API 统一挂 `/api` 前缀，认证端点为 `/api/auth/*`；健康检查、指标不挂业务前缀。
- 认证端点属于匿名面（captcha、login）或登录面（me、logout、password）；登录面凭 `Authorization: Bearer <token>` 访问。
- 密码哈希算法、令牌格式、会话存储由各后端自决，不出现在契约中。
- 不提供注册与刷新令牌；令牌过期后客户端重新登录。

## 端点

### GET /api/auth/captcha

登录前查询是否需要验证码。匿名访问。

```json
{ "captcha_required": true, "image": "<base64 图片，可选>", "captcha_id": "<本次验证码标识，可选>" }
```

不需要验证码时只返回 `{ "captcha_required": false }`。`image` 与 `captcha_id` 必须成对出现。

### POST /api/auth/login

匿名访问。请求体：

```json
{ "username": "string(1-64)", "password": "string(8-256)", "captcha": "可选", "captcha_id": "可选" }
```

成功返回 200：

```json
{
  "access_token": "string",
  "token_type": "Bearer",
  "expires_in": 7200,
  "captcha_required": false,
  "user": {
    "id": 1, "username": "admin", "display_name": "管理员",
    "roles": ["admin"], "permissions": ["*:*:*"]
  }
}
```

`expires_in` 单位为秒，是 `access_token` 的剩余有效期；`captcha_required` 告知下次登录是否需要验证码。

### GET /api/auth/me

登录面。返回当前令牌对应的用户：

```json
{ "user": { "id": 1, "username": "admin", "display_name": "管理员", "roles": ["admin"], "permissions": ["*:*:*"] } }
```

`PermissionUser` 字段固定为 `id`、`username`、`display_name`、`roles[]`、`permissions[]`；后端不得加入令牌、密码、内部状态等字段。

**服务间身份桥**：内部服务（如 agent 后端的访问策略）可持有用户令牌调用本端点解析稳定用户标识与权限，用于准入判定；不得解析令牌内部结构或自建用户表。调用失败（401/5xx）时按契约错误处理，不得降级为放行。

### POST /api/auth/logout

登录面。撤销当前令牌，返回 204 无正文。令牌已失效时同样返回 204。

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
| 400 | `captcha_invalid` | 验证码错误或已过期 |
| 400 | `invalid_request` | 参数校验失败 |
| 401 | `invalid_credentials` | 用户名或密码错误，密码修改时旧密码不正确 |
| 401 | `unauthenticated` | 未携带令牌或令牌已失效 |
| 403 | `permission_denied` | 已认证但无权执行 |
| 403 | `account_locked` | 连续失败触发锁定或命中 IP 黑名单 |
| 500 | `internal_error` | 未分类服务端错误，不泄露内部细节 |

其他非认证端点沿用所在后端的既有错误形态；逐步向本形态收敛，不在本契约内强制。

## 权限词表

- `roles[]`：角色键，小写，如 `admin`。
- `permissions[]`：权限码，小写冒号分段（如 `system:user:list`），段可用 `*` 通配。
- `*:*:*` 表示全部权限，超级管理员必须拥有该权限码。
- 前端守卫只做界面裁剪，访问控制以后端校验为准。

两后端的种子数据必须保证 `admin` 角色关联 `*:*:*` 权限（Java 在管理员分支显式赋予；Python 通过种子权限行提供）。

## 验证要求

- 每个后端为本契约编写契约测试，覆盖：captcha 查询、成功登录（含响应形状）、错误凭据 401 `invalid_credentials`、验证码失败 400 `captcha_invalid`、me 形状、logout 204、改密 401/204。
- 接口变化必须同步本契约与两侧 OpenAPI 快照；契约测试先红后绿。

## 版本

- v1（2026-12）：初版，统一 `/api/auth/*` 五端点与错误形态。