# React 前端基座使用指南

本目录是可插拔前端工程基座：登录认证、运行时配置、HTTP 客户端、错误协调、可观测、
嵌入协议和极简应用壳沉淀为平台层；业务能力一律以模块（`src/modules/<feature>/`）接入。
适合独立系统，也适合作为被第三方系统 iframe 嵌入的页面。

## 环境要求

- Node.js 22–24、npm 10–11（Corepack 可选）；Windows 使用 `windows/` 入口。
- 后端默认 Java 应用后端 `http://127.0.0.1:15011`；派生 Python 项目改为 15012。

## 安装与启动

```bash
npm ci
bash ./start.sh local
bash ./stop.sh
```

本地端口 15010。开发服务只能通过 `start.sh` / `stop.sh` 管理，不得用其他命令绕过脚本直接启动。

## 在 VS Code 中启动

用 VS Code 打开本目录后，在集成终端执行 `code .` 确认工作区，然后运行
`bash ./start.sh local`，浏览器打开 `http://127.0.0.1:15010/app`。

## 路由与页面

| 路由 | 说明 |
| --- | --- |
| `/login` | 平台登录页，实现认证契约 `standards/auth-contract.md` |
| `/app` | 应用首页（首个注册模块） |
| `/app/integrations` | 平台接入演示（native/iframe 适配器） |
| `/app/reference-examples` | 开发样例，仅开发构建注册 |
| `/embed` | 嵌入形态容器，仅 `embedMode=iframe` 时注册 |
| `/integration/manifest.json` | 第三方宿主接入清单 |

## 模块化开发

1. 新建 `src/modules/<feature>/` 并编写 `manifest.ts`（契约见 [模块契约](module-contract.md)）；
2. 在 `src/app/modules/registry.ts` 登记一行；
3. 路由守卫、应用壳、导航、身份事件由基座统一处理，模块不写样板；
4. 页面与交互遵循 [`AI UI 设计与样式工程标准`](docs/standards/frontend/ai-ui-design-engineering-standard.md)；
5. 页面实现先参考 `src/modules/reference-examples/`（仅 local 开发注册，不是真实业务值；样例覆盖运行时访问、状态反馈、校验和测试模式）。

## 认证

- 登录、登出、当前用户、改密统一走 `/api/auth/*`（[认证契约](../../standards/auth-contract.md)）；
- 令牌保存策略由 runtime config `auth.tokenStorage` 决定：`memory`（默认）或 `session-storage`；
- 模块通过 `runtime.auth.subscribe` 感知登录、退出、切换账号与恢复失败。

## 运行时配置

配置源是 `runtime-config/runtime-config.<env>.json`（local/test/production），构建时复制为
`public/runtime-config.json`，开发服务按 `APP_ENV` 动态提供。schema 见
`src/shared/config/runtime-config-schema.ts`；字段变更必须同步三份 JSON 与测试。

## 嵌入第三方系统

被第三方系统 iframe 嵌入时：

1. 宿主把 `embedMode` 配置为 `iframe`，基座注册 `/embed` 路由；
2. 嵌入消息同时校验精确 origin allowlist 与 Zod schema（postMessage 协议）；
3. 宿主可通过 `runtime.auth.acceptPlatformToken` 注入已有登录态；
4. 宿主接入清单地址为 `/integration/manifest.json`。

### 嵌入调试

- 本地调试嵌入时把宿主 origin 加入 `postMessageOriginAllowlist`（仅 local；
  production origin allowlist 必须显式配置宿主域名，默认为空）；
- iframe 内页面高度通过 `platform/embed` 的 resize 上报同步，视口异常先查宿主 CSP；
- 嵌入形态下登录态优先来自 `acceptPlatformToken`，不依赖本地存储。

### 部署路由回退

BrowserRouter rewrite 规则：Nginx/网关需把应用根内未知路径回退到 `index.html`，
否则刷新子路由会 404；验收见 `tests/e2e/deployment-paths.spec.ts`。

## 验证

```bash
npm run api:check
npm run lint
npm run lint:styles
npm test
npm run build
npm run test:e2e
```

构建预算由 `build:budget` 守护：生产包不得包含 devOnly 模块；入口 ≤250KB、
最大 chunk ≤550KB、总量 ≤1,300,000B。

## 非目标

基座明确不做：SSR、micro-frontends 编排、全局状态库、第二套路由、动态菜单、
组织架构与多租户管理。需要 agent 能力时挂载 agent 对话模块（见宿主契约）。