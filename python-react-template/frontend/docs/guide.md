# Python React Template 前端

本目录是 React 企业应用脚手架源码，提供独立页面、iframe 嵌入、运行时配置、
平台消息和统一 API 客户端，不包含具体业务系统。页面实现必须遵循
[`AI UI 设计与样式工程标准`](../../../standards/frontend/ai-ui-design-engineering-standard.md) 和
[`AI 业务功能开发标准`](../../../standards/frontend/ai-feature-development-standard.md)。芯境 UI 规范作为可选
视觉配置档，仅在具体项目明确要求时使用。

## 1. 技术与目录

技术栈是 React 19、TypeScript、Vite、React Router、Ant Design、TanStack Query、
Zod、Vitest、MSW 和 Playwright。

| 路径                 | 职责                                                 |
| -------------------- | ---------------------------------------------------- |
| `src/app/`           | Provider、路由和应用壳                               |
| `src/bootstrap/`     | runtime config、router、query client 和 adapter 装配 |
| `src/modules/`       | 业务模块和页面                                       |
| `src/shared/`        | 通用组件、API、hook、配置和主题                      |
| `src/platform/`      | 认证、嵌入上下文、manifest 和消息总线                |
| `src/generated/api/` | 从后端 OpenAPI 自动生成的只读 TypeScript 类型        |
| `src/integrations/`  | native 与 iframe 适配器                              |
| `runtime-config/`    | `local`、`production` 两套构建配置源                 |
| `public/`            | 默认配置、平台 manifest 和静态资源                   |
| `tests/`             | 结构、单元、集成和 E2E 测试                          |

## 2. 页面与运行时契约

稳定入口如下：

| 地址                         | 用途                                 |
| ---------------------------- | ------------------------------------ |
| `/app`                       | 独立应用入口                         |
| `/embed`                     | iframe 嵌入入口                      |
| `/app/integrations`          | 集成适配器自检页                     |
| `/app/reference-examples`    | local 环境的 Ant Design 业务参考样例 |
| `/runtime-config.json`       | 启动配置                             |
| `/integration/manifest.json` | 平台发现清单                         |

应用在 React 渲染前加载并校验 `/runtime-config.json`。业务代码通过 runtime hook
获取配置、认证、API、路由和平台能力，不直接读取散落全局变量。`api.baseUrl`
默认是 `/api`，与后端前缀、Vite 代理和生产代理保持一致。

iframe token 只通过已校验 origin 的 `postMessage` 进入并保存在内存，不写入 URL、
cookie、localStorage 或 sessionStorage。生产 outbound 消息不能默认发送到 `*`。

生产静态服务必须配置 BrowserRouter rewrite：未知前端路由回退到 `index.html`，但
`runtime-config.json` 和 manifest 仍作为静态文件直接服务。

### 2.1. 第三方 iframe 嵌入调试

第三方宿主通过 iframe 打开 `/embed`，并使用经过 Zod 校验的 `postMessage` 协议同步
主题、上下文和内存 Token。本地通过 `/app/integrations` 完成嵌入调试；上线前必须将
production origin allowlist 配置为精确 Origin，不允许使用 `*`。

### 2.2. 业务模块与运行时访问

业务模块放在 `src/modules/<feature>/`。页面通过 runtime hook 获取 `apiClient`、认证、
Query Client、路由和平台能力，不直接调用 `fetch`，也不创建第二套运行时服务。

### 2.3. OpenAPI 契约与统一错误

后端真实路由通过 OpenAPI 同步为前端只读类型：

```bash
npm run api:sync
npm run api:check
```

`api:sync` 使用 `uv` 从 FastAPI Composition Root 导出 `openapi/openapi.json`，再生成
`src/generated/api/`。生成目录不得手工修改；业务模块从中导入类型，同时仍在运行时使用
Zod 校验不可信响应。`api:check` 只比较生成结果，契约过期时失败，已经包含在
`npm run check` 中。

所有网络和 HTTP 异常由 `src/shared/api/api-error.ts` 转换成带 `code`、`status`、
`userMessage` 和 `retryable` 的 `ApiError`。业务页面只按稳定错误码覆盖文案，不直接展示
后端原始消息、内部地址或异常堆栈。

每次请求自动携带 `X-Request-ID`。全局错误协调器统一处理重新认证、无权限、刷新和重试
动作，并将不含敏感信息的错误事件发送到控制台或可信 iframe 宿主。

### 2.4. 业务模块生成器

先复制并填写 `scripts/module-contract.example.json`，再预览或生成：

```bash
npm run generate:module -- --contract ./path/to/module-contract.json --dry-run
npm run generate:module -- --contract ./path/to/module-contract.json
```

生成器要求明确目标、不做范围、路由、API、权限、iframe 和验收条件，不猜 DTO 字段，也不
覆盖已有文件。生成页面带 `SCAFFOLD_TODO` 守卫；完成真实实现、行为测试和路由注册前，
`npm test` 会拒绝交付。

### 2.5. 权限契约

页面通过 `usePermission()` 或 `PermissionGuard` 检查 `resource:action` 权限。local 环境可在
`permissions.localDefaults` 配置开发权限；production 必须为空，由可信平台上下文的
`permissions` 数组提供。格式异常时默认拒绝。前端权限只控制入口和交互，后端仍负责最终鉴权。

local 参考页的“真实 FastAPI 契约”标签直接连接 `/api/demo/states`，展示 OpenAPI 类型、Zod、
runtime client、TanStack Query、权限和 `If-Match` 乐观锁的完整组合。

### 2.6. AI 自主设计与样式约束

AI 在写页面前先填写 [`AI UI 设计简报`](../../../standards/templates/frontend/ai-ui-design-brief.md)，明确用户任务、
内容优先级、视觉方向、信息密度、目标视口和状态矩阵。视觉风格不绑定芯境或其他品牌，但实现
必须使用 `src/styles/tokens.css` 的品牌无关 `--app-*` 语义 Token、模块作用域类名和统一响应式
断点。模块确需独立视觉语言时才增加 `<module>.tokens.css`。

`npm run lint:styles` 和源码守卫会拒绝内联样式、`!important`、非 `--app-*` 变量以及普通
组件 CSS 中散落的颜色值。这样 AI 可以自主设计，但不能绕开层级、维护性、响应式和无障碍规则。

## 3. 环境与依赖

支持 Node.js 22 至 24、npm 10 至 11，精确范围以 `package.json` 为准。依赖锁文件
是 `package-lock.json`，项目不使用 pnpm。

```bash
cd frontend
bash ./install.sh
```

`install.sh` 执行 `npm ci`，重建 `node_modules/` 并记录锁文件摘要。npm registry
继承机器、用户或环境配置，脚本不写死公共源或私仓地址。源码仓库上一级工作区存在
`.dependency-cache/npm/_cacache` 时，脚本会增加 `--prefer-offline` 优先使用缓存，
内网仓库缺少个别已锁定 tarball 时仍可完成安装；缓存没有的依赖继续从当前配置的
registry 获取。

服务器迁移后如缓存目录不同，可临时指定：

```bash
NPM_CACHE_DIR=/新的绝对缓存目录 bash ./install.sh
```

如果默认布局不同，优先通过机器环境变量设置 `NPM_CACHE_DIR`，不要把服务器绝对路径写入
源码脚本。缓存只保存依赖包，不能包含 npm Token 或私仓密码，也不提交到源码仓库。

环境只允许：

- `.env.local`：已跟踪的非敏感本地开发默认值，包含 Vite 地址、端口和 API 代理目标；私有覆盖使用被忽略的 `.env.<mode>.local`。
- `.env.production`：生产构建变量。
- `runtime-config/runtime-config.local.json`：本地浏览器运行配置。
- `runtime-config/runtime-config.production.json`：生产浏览器运行配置。
- `build.env`：`build.sh`、`publish.sh` 的默认构建环境。

### 3.1. 在 VS Code 中启动

在 VS Code 中打开项目后，仍然使用本目录的启动脚本管理开发服务：

```powershell
code .
bash ./install.sh
bash ./start.sh local
```

默认通过脚本启动后的访问地址是 `http://127.0.0.1:8002/app`。

## 4. 本地启动与停止

源码脚本只启动 `local` 开发服务：

```bash
cd frontend
bash ./start.sh local
```

默认地址是 `http://127.0.0.1:8002/app`。PID 和日志位于 `.runtime/dev.pid`、
`.runtime/dev.log`。锁文件变化后，`start.sh` 会拒绝使用旧依赖，必须重新运行
`install.sh`。

```bash
bash ./stop.sh
```

`start.sh production` 会明确拒绝；生产运行使用发布目录，不使用 Vite 开发服务器。

## 5. 检查与测试

```bash
npm run lint
npm run lint:styles
npm run antd:lint
npm run antd:usage
npm test
npm run build
npm run test:e2e
npm run test:e2e:update-snapshots
```

`npm test` 运行 Node 结构测试和 Vitest；`npm run check` 依次检查 OpenAPI 契约、lint、
测试、生产构建和 E2E。Playwright 默认使用独立端口 `18081`，避免与 `8002` 本地开发服务冲突；
缺少浏览器时先执行：

```bash
npx playwright install chromium
```

E2E 包含 axe 无障碍检查、键盘导航和桌面视觉回归。只有人工确认 UI 变化正确后才运行
`test:e2e:update-snapshots` 更新基线，不能用更新截图隐藏回归。

Ant Design CLI 6.5.4 已固定为开发依赖，并以 Ant Design 6.3.6 为查询目标。组件 API、
官方 Demo、Token 和检查数据随依赖安装，
安装完成后可离线使用。业务开发前先阅读
[`src/modules/reference-examples/README.md`](../src/modules/reference-examples/README.md)，再通过
`npm run antd:query -- demo <Component>` 查询与项目版本一致的官方样例。

## 6. 构建与发布

默认配置如下：

```dotenv
FRONTEND_BUILD_ENVIRONMENT=production
```

直接构建会在本目录生成 `dist/`，并写入 `runtime-config.json`、`BUILD_ENV` 和
`MANIFEST.sha256`：

```bash
bash ./build.sh
```

Vite 按 React、Ant Design、Query 和数据工具拆分 vendor chunk。`npm run build` 会检查
入口、最大 chunk 和总 JS 预算，体积超标时直接失败。

发布会先构建并校验 SHA256，再以暂存、备份、切换方式写入显式指定的外部交付目录：

```bash
DEPLOY_ROOT=/绝对/交付目录 bash ./publish.sh
```

源码仓库不猜测交付项目的位置。每次发布都必须使用以下任意一种方式指定安全的绝对路径：

```bash
DEPLOY_ROOT=/绝对/交付目录 bash ./publish.sh
bash ./publish.sh --deploy-root /绝对/交付目录
```

脚本固定生成 `${DEPLOY_ROOT}/frontend`。部署目录或服务器路径变化时只调整调用参数，
不要把具体机器路径写回源码脚本。

## 7. 清理

运行中的开发服务必须先停止，再执行：

```bash
bash ./clean.sh
```

脚本删除 `node_modules/`、`dist/`、`.runtime/`、覆盖率、Playwright 报告和
TypeScript 编译缓存，保留源码和环境模板；外部发布目录不在清理范围内。
清理后再次运行需要先执行 `install.sh`。

## 8. 生产运行与非目标

- 生产静态托管、反向代理、Docker 和离线安装由独立交付项目负责，本源码仓库不包含这些入口。
- 本目录不提供 SSR、SEO、micro-frontends（微前端）、持久化 bearer token 或具体业务功能。
- `dist/` 是生成层，问题必须从源码、配置或构建脚本修复，不能直接改产物。

## 应用子路径与独立交付（2026-10-18）

`PUBLIC_PATH` 同时派生资源路径、Router basename、runtime-config.json 加载路径，以及 runtime JSON 中默认 `/api` 的公开前缀。例：`/aiapp/python/` 对应 `/aiapp/python/app`、`/aiapp/python/runtime-config.json` 和 `/aiapp/python/api/*`；后端收到 `/api/*`。生产 runtime JSON 保留原结构，不包含秘密。显式自定义 API 地址继续按项目配置处理。

前端默认开发端口 8002，Python 后端 8000；Java 前端另用 8001。两个真实部署目录需分别设置应用根与后端端口。代码整合不改变原版界面与权限模型。在本目录使用 `bash ./build.sh production` 生成 dist/；后端在自己的目录构建。保留原 publish.sh，未授权不得向外部运行目录发布。

## 壳层与页面职责

壳层提供应用身份、导航和页面上下文，品牌及平台能力由本版 runtime 配置与 Provider 提供。业务模块负责页面主操作、查询/表单状态和危险操作确认；独立与嵌入运行按本项目路由及认证契约执行。新增或明显改造页面时填写通用设计简报，具体布局与验收证据保存在本项目中。

## 构建与测试入口

`build.sh [local|test|production]` 与 `windows/build.ps1` 只构建应用产物；TypeScript 使用 tsconfig.build.json，排除测试目录及 Vitest/Playwright 配置。完整源码类型检查使用 `npm run typecheck`，测试使用 `npm test`；Windows verify.ps1 同时执行类型、lint、样式和测试。测试文件保留在源码模板中，不进入 dist/。test 参数选择测试环境配置，不表示运行测试用例。
