# AGENTS.md

Windows 原生操作按 [Windows 说明](scripts/windows/README.md) 调用 `.\service.ps1`，Linux 调用 `bash service.sh`。依赖按本机重新安装。Windows 专属进程记录在 `.runtime/windows/`，Linux 记录在 `.runtime/`。在模板仓中继承上级协作规则。

本目录是**可插拔前端工程基座**：基座层（认证、权限、配置、HTTP、错误、可观测、嵌入、极简壳）沉淀在
`src/base`、`src/shared`、`src/app`；业务能力一律以模块接入 `src/modules/<id>/`。
模块接入规则见 [模块契约](docs/module-contract.md)；挂载外部模块（如 agent 对话）见 [宿主契约](docs/host-contract.md)。

## 修改页面与模块前必读

- 技术栈选型、分层职责、Generative UI 边界与派生应用决策遵循 [`Agentic 应用前端技术栈与架构选型决策`](docs/standards/frontend/agentic-frontend-stack-decisions.md)；
- 视觉体系与四类页面骨架遵循 [`Agentic 应用 UI/UX 设计系统规范`](docs/standards/ui/agentic-ui-design-system.md)（清透秩序蓝 · Precision Hybrid，支持明亮/深色/跟随系统与标准/紧凑双密度），可双击打开配套单文件离线交互视觉手册 [`agentic-ui-design-system.html`](docs/standards/ui/agentic-ui-design-system.html) 直观检视；
- 轻量原语与 Agentic 积木遵循 [`白盒组件体系与样式工程规范`](docs/standards/frontend/whitebox-component-standard.md)，优先复用 `src/shared/ui/`（6 原语）+ `src/shared/blocks/`（6 积木）与主题化 `antd@6.3.6`，图标默认使用 `lucide-react`，业务样式只消费 `--app-*` Token；
- 页面样式与视觉验收遵循 [`AI UI 设计与样式工程标准`](docs/standards/frontend/ai-ui-design-engineering-standard.md)，开发态可在 `/app/design-system` 直观对照样板间；
- 新增业务功能遵循 [`AI 业务功能开发标准`](docs/standards/frontend/ai-feature-development-standard.md)；
- 仅非标复杂页面按需填写极简设计简报：[`ai-ui-design-brief.md`](docs/standards/templates/frontend/ai-ui-design-brief.md)。

## 边界规则

- 页面与能力放 `src/modules/<feature>/`，先建 `manifest.ts` 再在 `src/app/modules/registry.ts` 登记；
- 两个以上真实复用点才下沉 `src/shared/`；基座层（`src/base`、`src/shared`、`src/app`）**永不 import 模块**；
- 基座通过 `runtime.auth.subscribe` 发布身份事件，模块挂载时订阅；基座不感知具体模块；
- 不引入第二套路由、全局状态库、UI 系统或 runtime 配置源。

## 配置与安全

- 配置源 `runtime-config/runtime-config.<env>.json`（local/test/production），schema 与公开样例 `public/runtime-config.json` 同步修改，部署时使用 `dist/runtime-config.json`；
- 业务请求必须走 runtime `apiClient`；接口类型以 `src/generated/api/` 为准，不手工修改；
- Java 后端的独立网页由服务端设置同源、可撤销的 HttpOnly 会话 Cookie。脚本只通过 `/api/auth/me` 恢复登录，变更请求按认证契约发送浏览器标记。禁止脚本读写会话 Cookie 或保存网页 Bearer；
- 其他明确使用脚本令牌的模式默认仅用内存（`auth.tokenStorage`），`session-storage` 需在配置中显式选择。脚本令牌不得进入 URL、日志、Cookie 或 localStorage；
- iframe 消息同时校验精确 origin allowlist 与 Zod schema；
- `.env*` 按主题中文分段，逐项注释；可选的 `build.env` 只保存非敏感构建默认值。

## 认证契约

登录、登出、当前用户、改密统一走 `standards/auth-contract.md` 的 `/api/auth/*`；
错误响应为 `{"error":{code,message,details}}`，错误码词表见 `src/shared/api/api-error.ts`。
生产 `permissions.localDefaults` 必须为空。

## 脚本契约

- `install` 依据 `package-lock.json`、`.npmrc` 重建依赖。local/test 使用 Vite，Linux production 使用独立 Nginx 配置。
- `build` 无参默认 production，可用进程或可选的 `build.env` 指定公开构建环境，`PUBLIC_PATH` 随构建写入 `dist/`。正式交付见 [发布说明](docs/delivery.md)。
- 仅通过本工程入口启停，禁止直接 `npm run dev`、`kill`、`pkill` 或操作系统 Nginx 服务。升级前先通过旧入口停止已核实归属的实例。

## OpenAPI

`openapi/openapi.json` 是提交的契约快照；`npm run api:sync` 优先用 `OPENAPI_SOURCE`（Java Springdoc）
或相邻 `backend/` 的 uv 导出，否则从快照生成 `src/generated/api/`。契约变化必须重新同步并提交。

## 完成前验证

```bash
bash service.sh verify
bash service.sh build production
```

入口、路由、runtime、嵌入或代理变化时追加 `npm run test:e2e`。构建预算（`build:budget`）
失败说明生产包混入了 devOnly 模块或超限，必须修根因，不得调预算放过。

## 项目环境 v2

配置变更同步维护 `startup.json` 的框架或业务输入、中文 `.env.example` 与回归测试。只提交样例，忽略三套私有环境文件、`.startup/` 和运行状态。命令或进程选择 `APP_ENV`，外部文件仅由本组件进程指定 `APP_ENV_FILE`。进程显式值优先，随后为选定文件和声明安全默认。禁止向构建、日志、浏览器和交付包传入私有配置。
