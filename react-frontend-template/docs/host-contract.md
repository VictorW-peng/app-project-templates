# 宿主契约（host contract）

本文描述可挂载模块（如 agent 对话模块）依赖本前端基座的稳定接口。基座升级保持这些
接口兼容；模块只依赖本文所列内容，不触碰基座内部实现。

## 依赖基线

- React 19.2.x、React DOM 19.2.x、Ant Design 6.3.x；模块不得自带第二份 React/antd。
- 仅聊天 UI 使用模板仓 `combinations/react-agent/` 中配对的清单和完整锁。宿主与仅 API 保留原清单和锁，不安装对话渲染器。
- `vite.config.ts` 与 `vitest.config.ts` 均设置 `resolve.dedupe: ['react','react-dom','antd','react-markdown']`。

## 运行时接口

| 接口 | 说明 |
| --- | --- |
| `useAppRuntime().auth.session` | Java 独立网页通过 `subscribe` 和 `getSnapshot` 观察会话，`getToken()` 始终返回 `undefined` |
| `useAppRuntime().auth.getToken()` | 仅显式使用脚本令牌的嵌入模式提供令牌 |
| `useAppRuntime().auth.subscribe(listener)` | 身份事件（invalidated/login/logout/switch/restore-failed）；模块挂载时订阅，退出与切换账号时重置自身状态 |
| `useAppRuntime().apiClient` | 统一 HTTP 客户端（超时、X-Request-ID、错误归一化） |
| `AuthGuard` | 登录守卫；模块路由默认已由注册表包裹 |
| `PermissionRuntime.can(permission)` | 独立网页只认 me 的确切权限码及 `*:*:*`，组件用 `useCan` 订阅变化 |
| `deploymentPaths(import.meta.env.BASE_URL)` | 应用根派生：`base`、`basename`、`apiBaseUrl` |

## 认证契约

模块不实现认证，消费 `standards/auth-contract.md` 定义的 `/api/auth/*` 端点：

- `GET /api/auth/me` 用于网页复核。服务间验证由后端独立处理，浏览器没有内部接口或服务头。
- Java 独立网页统一使用同源 `apiClient`，仅服务端操作 HttpOnly 会话，宿主消息不参与身份与授权。`auth.tokenStorage` 仅适用于显式使用脚本令牌的嵌入模式。
- 身份变化后模块必须丢弃旧状态，等待用户重新操作。独立页面以 `runtime.auth.session` 的核验结果决定是否挂载，登录只提交 `username` 和 `password`。普通聚焦和从管理页返回业务不额外核验。连续闲置 5 分钟后，首次操作在后台核验，宿主的受保护请求等待结果。

## 助手绑定与首开

初始化器生成的模块从 `shared/hooks/use-app-runtime` 读取宿主。给 `ChatProvider` 传入 `baseUrl={paths.apiBaseUrl + '/agent'}`、`credentials="same-origin"`、当前解析主题 `theme={resolvedTheme}`（通过 `useThemePreferences().resolvedTheme` 获取，兼容既有 `theme="light"` 调用）以及仅返回 `{'X-App-Client': 'browser'}` 的 `getAuthHeaders`。独立页在 Provider 内给 `ChatPage` 传 `home={paths.base + 'chat'}`，侧栏、内嵌、悬浮复用 `useChatBinding`。首开才挂对话，收起保留绑定，Esc 优先让内层处理，再收起并归还触发按钮焦点。侧栏避开 64px 顶栏及菜单。

只有当前订阅遇到 401 或明确的 409 `viewer_changed` 才经 `onIdentityInvalidated` 调 `runtime.auth.session?.recheck()`，不自动退出。对象 403、其他 409 和旧响应不触发。503 应提示服务暂不可用。退出、换人、换登录、失权或无法复核时，模块通过 `onIdentityChange` 清空已加载的绑定和选择，不保存草稿。已打开的助手在恢复焦点时仍单独向服务端核对 viewer，同一登录可继续编辑。不能用成员 ID 代替同次登录判断。

带侧栏的派生工程可设置 `PLAYWRIGHT_AGENT_DRAWER=1`，按部署前缀设置 `PUBLIC_PATH`，执行 `npm run test:e2e -- tests/e2e/agent-drawer.spec.ts`。该测试使用模拟网页 API 与 SSE，核对首次加载、收起与焦点、草稿保留、换登录和断流续读。普通宿主默认仅验证业务首屏不会请求聊天服务。

## 构建预算

`npm run build:budget` 输出未压缩 JS 的入口、所有入口静态可达总量、基础与异步渲染器的最大块及总量、全包总量。基础入口上限 250,000 B，单块 550,000 B，总量 1,300,000 B。仅聊天 UI 组合的 Mermaid 和 KaTeX 专用异步依赖单列，单块 750,000 B，合计 3,700,000 B。

脚本沿 Vite 清单的静态和动态导入遍历所有入口，只切出助手 MermaidView 动态加载 Mermaid 与助手异步加载 KaTeX、公式解析器 micromark-extension-llm-math 的边。能从其他路径到达的共用块、静态首屏和未列入清单的脚本仍计入基础。改动渲染器或升级依赖后重新核验两套构建。

## 样式令牌与主题密度

模块样式只消费语义化 CSS 变量，不硬编码色板，也不使用内联样式或 `!important`：

```css
.my-module-root {
  color: var(--app-color-text);
  font-family: var(--app-font-family-sans);
}
```

核心变量：`--app-color-text`、`--app-color-text-secondary`、`--app-color-brand`、
`--app-color-bg-page`、`--app-color-ai-*`、`--app-font-family-sans`、`--app-control-height`、`--app-radius-*`、`--app-space-*`。
变量定义见 `src/styles/tokens.css`；`ThemeProvider` 同步驱动 `data-theme`（`light` / `dark` / `auto`）、`data-density`（`comfortable` / `compact`）与 Ant Design `ConfigProvider`，满足 WCAG 2.2 AA 对比度。业务模块如需读取或响应当前主题与密度，统一使用 `src/shared/theme/` 导出的 `useThemePreferences()`，不得在模块内直接读写浏览器存储。

## 开发代理

需要后端的模块在 manifest 声明 `devProxy: { prefix, env }`（如 `{ prefix: '/api/agent', env: 'AGENT_PROXY_TARGET' }`），
并在部署网关保持同一前缀：

- Vite 规则必须排在通用 `/api` 规则之前（`tests/contract/proxy-declarations.test.mjs` 守护）；
- 流式响应（SSE）路径须关闭代理缓冲与缓存，透传 `Authorization`、`Last-Event-ID`；
- 生产网关同源转发，认证头透传策略与基座一致。

Linux 原生和镜像均使用 [Nginx 站点模板](../deploy/nginx/site.conf.template)。上游地址仅接受 HTTP(S) 源地址，例如 `http://backend:15011`，不带账号、路径、查询参数或尾斜杠。构建路径为 `/orders/` 时，`/orders/api/auth/me` 转发至 `API_PROXY_TARGET` 的 `/api/auth/me`，`/orders/api/health/liveness` 转发至 `/health/liveness`。配置 `AGENT_PROXY_TARGET` 后，`/orders/api/agent/events` 优先转发至 Agent 的 `/api/events` 并关闭响应缓冲。未配置时对应路径返回 404。两端都在通用转发前拦截内部路径和 MCP，移除 `X-Agent-Service-Token`。同源 Cookie 或 Bearer、Origin、`X-App-Client`、`X-Chat-Viewer`、`Last-Event-ID` 和请求 ID 随原请求传输。未来同端口模式可在 `rewriteAgentPath` 显式选 `shared`，并同步调整生产代理分支，当前默认独立上游。

浏览器刷新应用页面可回退首页。配置、静态文件不存在时返回 404，API 保留上游的状态码和响应体。生产部署需在实际前缀下核对 `runtime-config.json` 和 `integration/manifest.json`。

## 可选的芯境网页入口

默认 `auth.loginMode=local`，网页保持原账号密码表单和成员表，不调用芯境接口。选择 `xinjing` 时，在对应环境的运行时配置中同时设置 `auth.localLoginEnabled`。只有显式为 `true` 才显示折叠的本地入口。后端负责核验账号白名单、准入和权限。前端不接收名单、验签配置或密钥。Vite 启动时和生产网关渲染配置时读取模式，修改后应按工程流程重新启动。

芯境在新标签页直接打开同源的 `<base>api/xinjing/entry`。仅由网关转交给会话服务，网页不构造首跳链接。网关移除站点前缀、来源头和内部服务头，禁止缓存、携带来源和记录原始查询。代理和上游均须容纳 8192 字符参数及原有 Cookie。外层网关也须关闭该入口的请求行、异常和跟踪参数记录。上游故障回到站内固定错误页。

- 成功返回 `<base>app#xj-entered`。宿主删除标记并通知其他标签复核，只接受 `me` 核验后的身份与权限。
- 失败返回 `<base>login` 加 `#xj-pending`、`#xj-denied`、`#xj-disabled` 或 `#xj-error`。标签隔离期间不复核共享会话、不退出其他标签，也不提供返回裸登录页的链接。可重新从芯境进入，或在已开放的入口显式登录。退出仅撤销当前应用登录。
- 成员页按当前页批量读取登录来源。来源标记不授予密码登录资格。管理员通过受控渠道核实完整主体并手动输入。待授权使用记录编号和 `expected_sub`，预关联使用 `sub`。开通新成员需选择普通角色，关联已有成员须明确选择非本人、已启用且可管理的未关联本地成员。冲突后重新核实。完整输入不进入本地存储、查询键或日志。

### 单独同步管理类型

基础 `npm run api:sync` 与 `npm run api:check` 优先采用 `OPENAPI_SOURCE`。相邻 `backend/` 为 Python 工程且未指定来源时，脚本使用已安装的 `.venv-windows` 或 `.venv` 调用导出器，显式选择 `--scope application`，不会创建环境。独立模板没有相邻后端时使用已提交的基础快照。

Java 选配导出包含首跳和管理操作。只将管理 GET、POST 同步到 `openapi/xinjing.json` 与 `src/generated/xinjing/`。派生后将路径指向实际导出文件，核对应用标题和 Cookie 名。未指定来源时选配检查使用自己的快照。

```powershell
$env:XINJING_OPENAPI_SOURCE = '../java-backend-template/app-server/target/openapi/xinjing.json'
npm run api:sync -- --xinjing
npm run api:check -- --xinjing
```

## 明确不提供

- 全局状态库、第二套路由、第三方自定义主题引擎（基座内置单一语义源的明亮/深色/跟随系统与标准/紧凑双密度偏好切换）；
- 模块间事件总线（模块互相独立，不横向调用）；
- 多租户、组织架构、动态菜单等管理面能力。
