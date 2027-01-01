# AGENTS.md

Windows 原生操作按 [Windows 说明](scripts/windows/README.md) 调用 `.\service.ps1`，Linux 调用 `bash service.sh`。依赖按各自操作系统独立安装；Windows 进程状态记录在 `.runtime/windows/`，Linux 记录在 `.runtime/`。在本模板仓内同时遵循仓库根 `AGENTS.md`。

本目录是**可插拔前端工程基座**：基座层（认证、权限、配置、HTTP、错误、可观测、嵌入、极简壳）沉淀在 `src/base`、`src/shared`、`src/app`；所有业务能力均以模块接入 `src/modules/<id>/`。模块接入规则见 [模块契约](docs/module-contract.md)，挂载外部模块（如 Agent 对话）见 [宿主契约](docs/host-contract.md)。

## 修改页面与模块前必读

- 技术栈选型、分层职责、Generative UI 边界与派生应用决策遵循 [`Agentic 应用前端技术栈与架构选型决策`](docs/standards/frontend/agentic-frontend-stack-decisions.md)；
- 视觉体系与四类页面骨架遵循 [`Agentic 应用 UI/UX 设计系统规范`](docs/standards/ui/agentic-ui-design-system.md)（清透秩序蓝 · Precision Hybrid，支持明亮/深色/跟随系统与标准/紧凑双密度），可双击打开配套单文件离线交互视觉手册 [`agentic-ui-design-system.html`](docs/standards/ui/agentic-ui-design-system.html) 直观检视；
- 轻量原语与 Agentic 积木遵循 [`白盒组件体系与样式工程规范`](docs/standards/frontend/whitebox-component-standard.md)，优先复用 `src/shared/ui/`（6 原语）+ `src/shared/blocks/`（6 积木）与主题化 `antd@6.3.6`，图标默认使用 `lucide-react`，业务样式只消费 `--app-*` Token；
- 页面样式与视觉验收遵循 [`AI UI 设计与样式工程标准`](docs/standards/frontend/ai-ui-design-engineering-standard.md)，开发态可在 `/app/design-system` 直观对照样板间；
- 新增业务功能遵循 [`AI 业务功能开发标准`](docs/standards/frontend/ai-feature-development-standard.md)；
- 仅非标复杂页面按需填写极简设计简报：[`ai-ui-design-brief.md`](docs/standards/templates/frontend/ai-ui-design-brief.md)。

## 边界规则

- 页面与业务能力放在 `src/modules/<feature>/`，先编写 `manifest.ts`，再在 `src/app/modules/registry.ts` 登记；
- 出现两个以上真实复用点时才下沉到 `src/shared/`；基座层（`src/base`、`src/shared`、`src/app`）仅允许 `src/app/modules/registry.ts` 导入模块清单；
- 基座通过 `runtime.auth.subscribe` 发布身份事件，模块挂载时订阅；基座不感知具体模块；
- 不引入第二套路由、全局状态库、UI 系统或 runtime 配置源。

## 配置与安全

- 浏览器公开配置源为 `runtime-config/runtime-config.<env>.json`（`local`/`test`/`production`），修改字段须同步更新 schema 与公开样例 `public/runtime-config.json`，部署时使用 `dist/runtime-config.json`；
- 业务请求统一走 runtime `apiClient`；接口类型以 `src/generated/api/` 为准，不得手工修改生成文件；
- 独立网页使用服务端签发的同源、可撤销 `HttpOnly` 会话 Cookie，前端仅通过 `/api/auth/me` 恢复登录态，写操作按认证契约附带浏览器标记头；禁止脚本读写会话 Cookie 或在浏览器保存网页 Bearer；
- 显式使用脚本令牌的嵌入模式默认仅用内存存储（`auth.tokenStorage`），`session-storage` 需在配置中显式指定；脚本令牌严禁进入 URL、日志、Cookie 或 `localStorage`；
- iframe 消息同时校验精确 `origin allowlist` 与 Zod schema；
- `.env*` 按中文主题分段并逐项注释；可选的 `build.env` 仅保存非敏感构建默认值。

## 认证契约

登录、登出、当前用户与改密统一遵循 `standards/auth-contract.md` 的 `/api/auth/*`；错误响应为 `{"error":{code,message,details}}`，错误码词表见 `src/shared/api/api-error.ts`。生产环境的 `permissions.localDefaults` 必须为空。

## 脚本契约

- `install` 依据 `package-lock.json` 与 `.npmrc` 重建依赖。`local`/`test` 使用 Vite 开发服务器，Linux `production` 使用独立 Nginx 配置；
- `build` 不传参时默认构建 `production`，可通过环境变量或可选的 `build.env` 指定公开构建环境，`PUBLIC_PATH` 随构建写入 `dist/`。正式交付流程见 [发布说明](docs/delivery.md)；
- 启停统一通过本工程入口脚本执行，禁止直接运行 `npm run dev`、`kill`、`pkill` 或操作系统级 Nginx 服务。

## OpenAPI

`openapi/openapi.json` 是已提交的接口契约快照；`npm run api:sync` 优先读取 `OPENAPI_SOURCE`（如 Java Springdoc 导出）或相邻 `backend/` 的 uv 导出，否则从本地快照生成 `src/generated/api/`。接口契约变更时必须重新同步并提交。

## 完成前验证

```bash
bash service.sh verify
bash service.sh build production
```

入口、路由、runtime、嵌入或代理逻辑有改动时，追加执行 `npm run test:e2e`。`build:budget` 检查 JS 体积，超限须修复根因，禁止调大预算放过。另查生产产物是否含 `devOnly` 模块。

## 项目环境 v2

配置变更须同步维护 `startup.json` 的框架或业务输入、中文 `.env.example` 与回归测试。仓库只提交公开样例，忽略三套私有环境文件、`.startup/` 和运行状态目录。命令与进程须保持同一 `APP_ENV`，外部配置文件仅由本组件进程通过 `APP_ENV_FILE` 指定。配置按“进程显式值 > 选定环境文件 > 声明安全默认值”优先级生效。禁止向构建产物、日志、浏览器和交付包传入私有配置。
