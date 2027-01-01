# 应用认证契约 v1

本契约统一约束 Java Spring Boot 与 Python FastAPI 两个应用后端向同一 React 前端基座提供的登录与会话行为。两端可独立选择内部凭据格式和会话存储方案，具体实现与验证范围以各模板的 OpenAPI 导出和契约测试为准。

## 1. 基本原则

- 业务 API 统一挂载在 `/api` 前缀下，认证端点位于 `/api/auth/*`。
- Java 的 Actuator 随 `/api` 上下文提供 `/api/actuator/health/liveness`、`/api/actuator/health/readiness` 和 `/api/actuator/prometheus`。浏览器代理拦截 `/api/actuator/*`，探测与采集走受控运维网络。
- Python 探针为 `/health/liveness` 和 `/health/readiness`，Prometheus 默认路径为 `/metrics`，均位于业务前缀之外。
- 认证接口共四个端点，仅登录接口允许匿名访问。网页客户端使用同源 `HttpOnly` Cookie，API 客户端使用 `Authorization: Bearer <token>`；单次请求只能使用其中一个认证渠道。
- 密码哈希算法、令牌格式与会话存储细节由各后端自行实现，不暴露在对外契约中。
- 不提供自助注册与刷新令牌（Refresh Token）；会话到期后由客户端重新登录。

## 2. 认证端点

### `POST /api/auth/login`

匿名访问。请求体仅接受以下两个必填 JSON 字段，多余字段按 `400 invalid_request` 拒绝。密码要求非全空白、长度 `8–256` 个字符且 UTF-8 编码不超过 `72` 字节；开通账号及修改密码遵循同一校验规则。

```json
{ "username": "string(1-64)", "password": "string(8-256)" }
```

API 客户端登录成功返回 HTTP `200`：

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

- `expires_in` 表示响应返回时距离本次登录截止时刻的正整数秒数。有效期可按应用配置，默认从登录成功起固定 `72` 小时（`259200` 秒）；任何复核、业务访问、流式订阅或后台任务均不续期。
- 网页登录成功时，响应体只包含 `user` 和 `expires_in`，会话凭据通过 `Set-Cookie` 签发；API 登录成功时不写 `Set-Cookie`。

### `GET /api/auth/me`

实时复核当前登录的有效性、成员启用状态以及最新角色与权限。网页与 API 客户端的成功响应结构一致：

```json
{
  "user": {
    "id": 1,
    "username": "admin",
    "display_name": "管理员",
    "roles": ["admin"],
    "permissions": ["*:*:*"]
  },
  "expires_in": 258900
}
```

`user`（`PermissionUser`）固定包含 `id`、`username`、`display_name`、`roles[]`、`permissions[]` 五个字段，后端不得附加令牌、密码哈希或内部状态字段。

> **长任务与 Agent 服务复核**：`/api/auth/me` 仅返回当次请求的身份与权限。Agent 等后台服务在长周期任务中需要绑定具体某次登录并反复复核时，必须走 [Agent 访问应用契约 v1](agent-access-v1.md) 定义的受保护服务间接口，通过非凭据登录引用核验，严禁留存用户 Cookie/Bearer，也不能仅凭用户 ID 放行；无法复核时必须中止受限操作。

### `POST /api/auth/logout`

仅撤销当前携带的本次登录。已失效的凭据同样返回 HTTP `204`（无响应体）；未携带任何凭据时返回 `401`。网页客户端退出成功时，服务端按原 Cookie 名称和路径清除 Cookie。成员被停用时，其名下全部登录立即撤销，后续重新启用也不会恢复旧登录。

### `PUT /api/auth/password`

需已登录访问，用于修改当前用户密码。请求体如下：

```json
{ "old_password": "string", "new_password": "string(8-256)" }
```

修改成功返回 HTTP `204`；`old_password` 校验失败返回 `401 invalid_credentials`。

## 3. 错误契约

四个认证端点的错误响应统一采用 HTTP 状态码搭配稳定错误码结构：

```json
{
  "error": {
    "code": "invalid_credentials",
    "message": "用户名或密码不正确。",
    "details": null
  }
}
```

| 状态码 | 错误码 | 语义 |
| --- | --- | --- |
| 400 | `invalid_request` | 请求参数或结构校验失败 |
| 401 | `invalid_credentials` | 用户名或密码错误，或修改密码时旧密码不正确 |
| 401 | `unauthenticated` | 未携带凭据、渠道不符或凭据已失效 |
| 403 | `permission_denied` | 已认证但无权执行，或网页来源/标记校验被拒 |
| 403 | `account_locked` | 连续失败触发账号锁定或命中 IP 黑名单 |
| 500 | `internal_error` | 未分类服务端异常，不泄露内部细节 |

应用成员管理、角色管理和示例台账使用业务错误体 `{code, msg, errorCode}`（其中 `code` 与 HTTP 状态码一致）。上述管理操作与四个认证端点的参数错误统一返回 HTTP `400`，并保持 OpenAPI 描述与运行时行为一致；其余业务接口遵循各自工程规范。

## 4. 权限词表

- `roles[]`：小写角色标识列表，例如 `admin`。
- `permissions[]`：按完整三段式权限码精确匹配，例如 `business:example:query`，不支持单星号或部分段通配。
- `*:*:*` 代表全部权限，超级管理员角色必须关联该权限码。
- 前端路由和按钮守卫仅做界面裁剪，所有访问控制以后端逐次鉴权为准。

Java 与 Python 两套后端的初始权限配置必须保证 `admin` 角色拥有 `*:*:*`（Java 在管理员分支显式赋予，Python 通过初始权限关联提供）。

## 5. 独立网页会话规则

网页登录以及依赖 Cookie 的写操作，必须同时携带 `X-App-Client: browser` 请求头与精确匹配允许列表的单个 `Origin` 请求头：

- **Cookie 属性**：签发仅对当前主机生效的 `HttpOnly`、`SameSite=Lax` Cookie，路径为站点前缀拼接 `/api`（例如 `/api` 或 `/tools/api`）。生产环境强制要求 HTTPS 并启用 `Secure` 属性。默认持久化时间取本次登录的剩余秒数；共享终端场景可关闭持久化，使其随浏览器会话结束失效。
- **渠道隔离**：API 客户端登录不得携带 `X-App-Client: browser`、`Origin` 或应用 Cookie；网页与 API 两种登录请求均禁止携带 `Authorization` 头。
- **单一凭据校验**：每次请求只接受一个本应用 Cookie 或一个格式合法的 Bearer 令牌。重复、混用凭据，或 Bearer 与网页标记头同时出现时返回 `400 invalid_request`；来源或网页标记不合法返回 `403 permission_denied`；渠道不符或会话失效返回 `401 unauthenticated`；会话存储异常返回 `500 internal_error`。所有敏感认证响应必须带 `Cache-Control: no-store`。
- **页面恢复与实时鉴权**：首次打开、刷新或重新进入页面时先调用 `/api/auth/me`，校验通过后再渲染受保护内容。权限变更实时生效，后端对每次业务请求重新鉴权。

## 6. 验证与版本

- 两套后端均须通过契约测试覆盖四个端点的请求与响应精确字段、非法参数 `400 invalid_request`、错误凭据 `401 invalid_credentials`、`/me` 响应结构、`/logout` 返回 `204` 以及改密 `401`/`204` 行为。
- 推荐的联调验证场景：分别以网页头与纯 API 方式登录同一账号，确认仅 API 响应含 `access_token`、仅网页响应含 `Set-Cookie`；网页退出后 API 的 `/me` 仍返回 `200`；撤回业务权限后对应业务请求立返 `403`；停用并重新启用账号后旧 API 的 `/me` 返回 `401`；跨站或缺头的网页退出返回 `403` 且原有会话不受影响。
- 接口契约发生任何变更时，须同步更新本文档与两端 OpenAPI 快照，先补充失败测试再修改实现。

**版本记录**：`v1`（2026-12）—— 统一 `/api/auth/*` 四个认证端点、账号密码登录流程、网页 Cookie 会话规则及错误契约。
