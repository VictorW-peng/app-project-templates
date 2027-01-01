# 宿主契约（host contract）

本文定义可挂载模块（例如 Agent 对话模块）依赖本前端基座的稳定接口。基座升级时保持这些接口向后兼容；外部模块只依赖本文约定的公开契约，不触碰基座内部实现。

## 依赖基线

- React `19.2.x`、React DOM `19.2.x`、Ant Design `6.3.x`；挂载模块不得自带第二份 React 或 Ant Design。
- 仅包含聊天 UI 的项目使用模板仓 `combinations/react-agent/` 中配对的依赖清单与锁文件；普通宿主与仅 API 项目保留原清单与锁文件，不安装对话渲染器。
- `vite.config.ts` 与 `vitest.config.ts` 均配置 `resolve.dedupe: ['react', 'react-dom', 'antd', 'react-markdown']`。

## 运行时接口

| 接口 | 说明 |
| --- | --- |
| `useAppRuntime().auth.session` | 独立网页通过 `subscribe` 与 `getSnapshot` 观察会话状态，`getToken()` 始终返回 `undefined` |
| `useAppRuntime().auth.getToken()` | 仅在显式使用脚本令牌的嵌入模式下提供令牌 |
| `useAppRuntime().auth.subscribe(listener)` | 订阅身份事件（`invalidated`/`login`/`logout`/`switch`/`restore-failed`），模块挂载时订阅并在退出或换人时重置自身状态 |
| `useAppRuntime().apiClient` | 统一 HTTP 客户端，封装超时控制、`X-Request-ID` 传播与错误归一化 |
| `AuthGuard` | 登录守卫，模块路由默认由注册表自动包裹 |
| `PermissionRuntime.can(permission)` | 独立网页按 `/api/auth/me` 返回的精确权限码及 `*:*:*` 判定，组件通过 `useCan` 订阅变化 |
| `deploymentPaths(import.meta.env.BASE_URL)` | 基于部署根路径派生 `base`、`basename` 与 `apiBaseUrl` |

## 认证契约

挂载模块不自行实现认证，而是直接消费 `standards/auth-contract.md` 定义的 `/api/auth/*`：

- 浏览器通过 `GET /api/auth/me` 复核会话；后端与 Agent 的服务间身份核验由服务端内部契约独立处理，浏览器不接触内部路径或服务鉴别头。
- 独立网页统一通过同源 `apiClient` 通信，由服务端维护 `HttpOnly` 会话，不依赖宿主消息传递身份或权限。`auth.tokenStorage` 仅用于显式启用脚本令牌的嵌入模式。
- 身份变化后，模块必须丢弃旧状态并等待用户重新操作。独立页面依据 `runtime.auth.session` 核验结果决定挂载，登录仅提交 `username` 与 `password`。常规窗口聚焦与从管理页返回业务页不触发额外核验；连续闲置 5 分钟后的首次操作会在后台静默核验，宿主的受保护请求将等待同一核验结果。

## 助手绑定与首次打开

初始化器生成的 Agent 模块通过 `shared/hooks/use-app-runtime` 读取宿主上下文，并向 `ChatProvider` 传入：
- `baseUrl={paths.apiBaseUrl + '/agent'}`
- `credentials="same-origin"`
- `theme={resolvedTheme}`（来自 `useThemePreferences().resolvedTheme`，兼容既有 `theme="light"` 调用）
- `getAuthHeaders`（仅返回 `{'X-App-Client': 'browser'}`）

独立对话页在 Provider 内向 `ChatPage` 传入 `home={paths.base + 'chat'}`；侧栏、内嵌与悬浮形态共用 `useChatBinding`。交互遵循以下约束：

- 首次打开面板时才挂载对话内容，收起时保留绑定；按 `Esc` 优先交给内层浮层处理，再收起面板并将焦点归还触发按钮；侧栏布局避开 `64px` 顶栏与菜单。
- 仅当当前流式订阅收到 `401` 或明确的 `409 viewer_changed` 时，才通过 `onIdentityInvalidated` 触发 `runtime.auth.session?.recheck()`（不自动退出）；普通对象 `403`、其他 `409` 及过期响应不触发复核，收到 `503` 时提示服务暂不可用。
- 遇到退出、换人、换登录、失权或无法复核时，模块通过 `onIdentityChange` 清空已加载的绑定与选中项，且不保留草稿。已打开的助手在窗口恢复焦点时会向服务端核对当前 viewer，同一登录可继续编辑，不得仅用成员 ID 代替“同一次登录”的判定。
- 带侧栏的派生项目可设置 `PLAYWRIGHT_AGENT_DRAWER=1` 并配合目标 `PUBLIC_PATH`，执行 `npm run test:e2e -- tests/e2e/agent-drawer.spec.ts` 验证懒加载、焦点归还、草稿保留、换登录与断流续读；普通宿主默认仅验证业务首屏不会请求聊天接口。

## 构建预算

`npm run build:budget` 统计未压缩 JS 的入口大小、静态可达总量、基础与异步渲染器的最大 chunk 及总包体：

- 基础包预算：入口 ≤ `250,000 B`、单 chunk ≤ `550,000 B`、基础总量 ≤ `1,300,000 B`；
- 聊天 UI 组合专用异步依赖（Mermaid 与 KaTeX 渲染边）单独核算：单 chunk ≤ `750,000 B`、合计 ≤ `3,700,000 B`。

脚本沿 Vite 清单遍历静态与动态导入，仅将助手 `MermaidView` 动态加载的 Mermaid 以及异步加载的 KaTeX / `micromark-extension-llm-math` 切入异步配额；凡可从其他路径到达的共用块、静态首屏与未列入清单的脚本仍计入基础预算。改动渲染器或升级依赖后需同时复验两套构建。

## 样式令牌与主题密度

模块样式只消费语义化 CSS 变量，不硬编码色板，也不使用内联样式或 `!important`：

```css
.my-module-root {
  color: var(--app-color-text);
  font-family: var(--app-font-family-sans);
}
```

核心变量包括 `--app-color-text`、`--app-color-text-secondary`、`--app-color-brand`、`--app-color-bg-page`、`--app-color-ai-*`、`--app-font-family-sans`、`--app-control-height`、`--app-radius-*` 与 `--app-space-*`（定义见 `src/styles/tokens.css`）。`ThemeProvider` 同步驱动 `data-theme`（`light`/`dark`/`auto`）、`data-density`（`comfortable`/`compact`）与 Ant Design `ConfigProvider`，满足 WCAG 2.2 AA 对比度要求。模块如需读取或响应当前主题与密度，统一调用 `src/shared/theme/` 导出的 `useThemePreferences()`，不得直接读写浏览器存储。

## 开发与生产代理

`manifest.ts` 中的 `devProxy: { prefix, env }`（例如 `{ prefix: '/api/agent', env: 'AGENT_PROXY_TARGET' }`）仅为模块元数据，不能自动注册 Vite 或生产代理。新增前缀按[开发代理](module-contract.md#开发代理)同步 `startup.json`、`vite.config.ts`、`deployment-paths.ts`、Nginx 模板与契约测试。

- 专用前缀排在通用 `/api` 之前。`tests/contract/proxy-declarations.test.mjs` 验证已接入的固定规则，新增前缀需补正反例。
- 流式响应（SSE）路径必须关闭代理缓冲与缓存，并透传 `Authorization` 与 `Last-Event-ID`；
- Linux 原生生产与容器镜像共用 [Nginx 站点模板](../deploy/nginx/site.conf.template)。上游地址仅接受纯 HTTP(S) 源地址（如 `http://backend:15011`），不带账号、路径、查询参数或尾斜杠。
- 以构建路径 `/orders/` 为例：`/orders/api/auth/me` 转发至 `API_PROXY_TARGET` 的 `/api/auth/me`，`/orders/api/health/liveness` 转发至 `/health/liveness`；配置 `AGENT_PROXY_TARGET` 后，`/orders/api/agent/events` 优先转发至 Agent 的 `/api/events` 并关闭缓冲，未配置时返回 404。
- 开发代理与生产 Nginx 均在通用转发前拦截内部路径（`/api/internal/*`）、Actuator 与 MCP 路径并移除 `X-Agent-Service-Token`，同时透传同源 Cookie/Bearer、`Origin`、`X-App-Client`、`X-Chat-Viewer`、`Last-Event-ID` 与请求 ID。若采用同端口服务模式，可在 `rewriteAgentPath` 显式选择 `shared` 并同步调整生产代理分支。
- 应用页面刷新回退到首页 `index.html`；缺失的静态文件或配置返回 404；API 原样透传上游状态码与响应体。生产部署后需在实际站点前缀下核对 `runtime-config.json` 与 `integration/manifest.json`。

## 可选的芯境网页入口

默认配置 `auth.loginMode=local`，网页展示常规账号密码登录表单，不调用芯境接口。启用 `xinjing` 模式时，接入约定要求显式配置 `auth.localLoginEnabled`。解析器允许省略该字段，只有值为 `true` 才显示折叠的本地登录入口。白名单、准入与权限全部由后端校验，前端不持有账号名单、验签配置或密钥。修改登录模式后需按工程流程重启开发服务或重新渲染生产 Nginx 配置。

- **首跳入口** 芯境在新标签页打开同源 `<base>api/xinjing/entry`，网页不拼接票据。网关只转发 GET，其他方法返回 404。剥离站点前缀并移除 `Referer` 和 `X-Agent-Service-Token`，此规则不移除 `Origin`。关闭缓存与原始查询日志，代理和上游须容纳最长 8192 字符的票据及已有 Cookie。后端另按 1024 个 UTF-8 字节限制主体。上游异常时跳转到固定站内错误页。
- **落地结果处理**：
  - 成功返回 `<base>app#xj-entered`：宿主移除哈希标记、通知其他标签页复核，并仅采信 `/api/auth/me` 核验后的身份与权限；
  - 失败返回 `<base>login` 附带 `#xj-pending`、`#xj-denied`、`#xj-disabled` 或 `#xj-error`：当前标签页处于隔离状态，不复核共享会话、不退出其他标签页，也不提供返回裸登录页的链接；用户可从芯境重新进入或在已开放入口显式登录。退出仅撤销当前应用会话。
- **成员页关联**：成员列表按当前页批量读取登录来源标记（来源标记不赋予密码登录资格）。管理员经受控渠道核实完整主体后手工录入：待授权记录提交记录编号与 `expected_sub`，预关联提交 `sub`；开通新成员需选择普通角色，关联已有成员须选择非本人、已启用且可管理的未关联本地成员。发生冲突时重新核实，完整主体严禁写入本地存储、查询键或日志。

### 单独同步管理类型

常规 `npm run api:sync` 与 `npm run api:check` 优先读取 `OPENAPI_SOURCE`；当相邻 `backend/` 为 Python 工程且未指定来源时，会使用已安装的 `.venv-windows` 或 `.venv` 自动调用 `--scope application` 导出器（不新建虚拟环境）；独立模板无相邻后端时回退使用本地快照。

前端只同步芯境管理类 `GET` 和 `POST` 至 `openapi/xinjing.json` 与 `src/generated/xinjing/`。下例为维护仓相邻 Java 模板路径。派生项目将 `XINJING_OPENAPI_SOURCE` 指向真实后端的选配导出并核对标题和 Cookie 名。省略该变量时使用本地选配快照。

```powershell
$env:XINJING_OPENAPI_SOURCE = '../java-backend-template/app-server/target/openapi/xinjing.json'
npm run api:sync -- --xinjing
npm run api:check -- --xinjing
```

## 明确不提供

- 全局状态库、第二套路由、第三方自定义主题引擎（基座内置单一语义源的明亮/深色/跟随系统与标准/紧凑双密度切换）；
- 模块间横向事件总线（模块彼此隔离，不横向调用）；
- 多租户、组织架构与动态菜单等管理面能力。
