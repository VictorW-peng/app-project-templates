# 宿主契约（host contract）

本文描述可挂载模块（如 agent 对话模块）依赖本前端基座的稳定接口。基座升级保持这些
接口兼容；模块只依赖本文所列内容，不触碰基座内部实现。

## 依赖基线

- React 19.2.x、React DOM 19.2.x、Ant Design 6.3.x；模块不得自带第二份 React/antd。
- Markdown 渲染按需由挂载方引入 `react-markdown@10.1.0`（当前基座默认不携带）。
- `vite.config.ts` 与 `vitest.config.ts` 均设置 `resolve.dedupe: ['react','react-dom','antd','react-markdown']`。

## 运行时接口

| 接口 | 说明 |
| --- | --- |
| `useAppRuntime().auth.getToken()` | 当前访问令牌；模块请求头用它携带 `Authorization: Bearer` |
| `useAppRuntime().auth.subscribe(listener)` | 身份事件（login/logout/switch/restore-failed）；模块挂载时订阅，退出与切换账号时重置自身状态 |
| `useAppRuntime().apiClient` | 统一 HTTP 客户端（超时、X-Request-ID、错误归一化） |
| `AuthGuard` | 登录守卫；模块路由默认已由注册表包裹 |
| `PermissionRuntime.can(permission)` | 粗粒度权限码判断；段通配 `*` |
| `deploymentPaths(import.meta.env.BASE_URL)` | 应用根派生：`base`、`basename`、`apiBaseUrl` |

## 认证契约

模块不实现认证，消费 `standards/auth-contract.md` 定义的 `/api/auth/*` 端点：

- `GET /api/auth/me` 同时是服务间身份桥；模块后端用它验证宿主传入的令牌；
- 令牌载体由基座配置（`auth.tokenStorage`：memory 或 session-storage）；
- 身份变化后模块必须丢弃旧状态，等待用户重新操作。

## 样式令牌

模块样式只消费语义化 CSS 变量，不硬编码色板：

```css
.my-module-root {
  color: var(--app-color-text);
  font-family: var(--app-font-family-sans);
}
```

核心变量：`--app-color-text`、`--app-color-text-secondary`、`--app-color-brand`、
`--app-color-bg-page`、`--app-font-family-sans`、`--app-radius-*`、`--app-space-*`。
变量定义见 `src/styles/tokens.css`；对比度满足 WCAG AA。

## 开发代理

需要后端的模块在 manifest 声明 `devProxy: { prefix, env }`（如 `{ prefix: '/api/agent', env: 'AGENT_PROXY_TARGET' }`），
并在部署网关保持同一前缀：

- Vite 规则必须排在通用 `/api` 规则之前（`tests/contract/proxy-declarations.test.mjs` 守护）；
- 流式响应（SSE）路径须关闭代理缓冲与缓存，透传 `Authorization`、`Last-Event-ID`；
- 生产网关同源转发，认证头透传策略与基座一致。

## 明确不提供

- 全局状态库、第二套路由、主题切换器（基座按配置单一主题）；
- 模块间事件总线（模块互相独立，不横向调用）；
- 多租户、组织架构、动态菜单等管理面能力。