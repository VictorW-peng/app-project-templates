# Java React Template 前端

这是 Platform Java 后端的 React 19 管理前端，使用 TypeScript、Vite、Ant Design、TanStack Query 和 Zod。页面通过统一 runtime API client 访问 `/api`，并按 `{ code, msg, data, rows, total }` 契约校验响应；后端实现源自 RuoYi `v3.9.2` 的精简与 PostgreSQL 适配。

UI 修改遵循 [`AI UI 设计与样式工程标准`](../../../standards/frontend/ai-ui-design-engineering-standard.md) 和 [`AI 业务功能开发标准`](../../../standards/frontend/ai-feature-development-standard.md)。

## 路由与功能

| 路由 | 功能 |
| --- | --- |
| `/login` | 验证码登录 |
| `/app` | 跳转用户管理 |
| `/app/system/users` | 用户管理、密码重置、Excel 导入/导出 |
| `/app/system/roles` | 角色、菜单授权、自定义部门数据范围、导出 |
| `/app/system/departments` | 部门管理 |
| `/app/system/menus` | 菜单和按钮权限 |
| `/app/system/dictionaries` | 字典类型、字典数据、缓存刷新和导出 |
| `/app/monitor/operation-logs` | 操作日志、详情、导出和清理 |
| `/app/monitor/login-logs` | 登录日志、导出、清理和账号解锁 |

`/app/reference-examples` 只在 local 开发构建中存在。旧模板的 `/embed` 与 `/app/integrations` 不再注册为产品路由；第三方 iframe、postMessage、`/integration/manifest.json` 等平台库暂时保留供后续明确需求复用。当前非目标包括 SSR、micro-frontends 和生产嵌入调试。若将来恢复嵌入，必须设置精确的 production origin allowlist。

生产静态服务需要配置 BrowserRouter rewrite，将未知页面路由回退到 `index.html`。

## 运行时访问

业务模块只能通过 `useAppRuntime()` 获取 API、认证、权限和 Query Client，不直接发起网络请求。统一响应由 `src/shared/api/platform-client.ts` 解析；登录成功后从 `/getInfo` 与 `/getRouters` 获取权限和动态菜单，按钮权限与后端权限码一致。

## 安装与启动

`install.sh` 内部使用锁文件等价的 `npm ci`，npm/Corepack 安装源统一读取本项目 `.npmrc`，仓库默认值为 `https://registry.npmjs.org/`。在其他环境按需求修改 `.npmrc` 中的 `registry`，安装脚本会排除继承的 `NPM_CONFIG_REGISTRY` / `npm_config_registry` 覆盖，并让 Corepack 使用同一地址。日常不要绕过脚本。

排查实际安装源时先运行 `bash ./install.sh --check-registry`，只读取配置，不删除或安装 `node_modules`，也不启停服务。直接执行 `npm config get registry` 仍遵循 npm 自身的环境变量优先级，因此可能与经过项目脚本处理后的结果不同。

`package-lock.json` 中官方 `registry.npmjs.org` 的制品地址会按 npm 规则使用当前 registry，无需为此次换源重建锁文件；历史上锁到其他自定义域名的地址则需单独检查。`--prefer-offline` 只优先使用缓存，不决定 registry。说明见 [npm registry 文档](https://docs.npmjs.com/misc/registry/)。

```bash
bash ./install.sh
bash ./start.sh local
bash ./restart.sh local
bash ./stop.sh
```

Windows 下也统一从 Git Bash 执行以上命令；脚本会调用隐藏窗口的受控 PowerShell 子进程，并继续使用 `.runtime/` 中的进程状态安全启停。不要直接运行 `npm run dev`、`vite`、`kill`、`pkill` 或 `killall` 管理项目服务。

### 在 VS Code 中启动

```bash
code .
bash ./install.sh
bash ./start.sh local
```

打开 `http://127.0.0.1:8001/app`。本地 Vite 把 `/api` 代理到 `http://127.0.0.1:8080`。

## 验证和构建

```bash
npm run lint
npm run lint:styles
npm test
npm run build
npm run test:e2e
```

同步 Springdoc OpenAPI：

```bash
OPENAPI_SOURCE=http://127.0.0.1:8080/api/v3/api-docs npm run api:sync
npm run api:check
```

依赖、开发服务、构建和清理分别使用 `install.sh`、`start.sh`、`restart.sh`、`stop.sh`、`build.sh`、`clean.sh`；生成的 `dist/` 不提交。

## 前端配置

`project.json` 是应用 ID 与展示名称的唯一入口，页面品牌与浏览器标题共同使用它；展示版本来自 `package.json`。`src/shared/config/app-config.ts` 组装配置，Vite 根据 APP_ENV（local/production）在构建时固定。修改后重新构建，不再读取或挂载 runtime-config.json；服务端配置仍独立管理。更换应用 ID 或此次升级存储规则后需要重新登录，旧共享 token 不自动迁移。

默认根路径部署时，浏览器页面访问 `/app`、`/login`，接口请求访问站点根 `/api/...`，Nginx 将 `/api/` 原样转发到后端服务；后端固定使用 `server.servlet.context-path=/api`。

若前端挂载到 `/aiapp/xxxx/`，只配置现有 `PUBLIC_PATH=/aiapp/xxxx/`，框架自动同步以下路径：

- 静态资源位于 `/aiapp/xxxx/`，React Router basename 为 `/aiapp/xxxx`。
- API baseUrl 为 `/aiapp/xxxx/api`，Vite 开发代理自动移除应用根。
- Nginx 必须按 [部署路径说明](deployment.md) 将相同前缀映射回后端 `/api`，并为页面刷新提供 index.html 回退。
- 业务路由仍写 `/app/...`，接口模块仍写 `/system/...` 或 `/business/...`；不能重复添加应用根。

在本目录执行 `bash ./build.sh production` 构建前端，产物位于 dist/；Java 后端在自己的目录构建。各程序独立构建，没有仓库根统一发布层。原 publish.sh 已移除。

## 壳层与页面职责

壳层提供应用身份、导航和当前页面上下文，实际模块入口与按钮权限遵循后端菜单及本项目认证运行时。页面主操作、数据状态和危险操作由业务模块负责。视觉与 Token 映射以本项目 V3.2 落地标准为准；新增或明显改造页面时填写通用设计简报，保留本项目自己的设计和验收证据。

## 构建与测试入口

`build.sh [local|test|production]` 与 `windows/build.ps1` 只构建应用产物；TypeScript 使用 tsconfig.build.json，排除测试目录及 Vitest/Playwright 配置。完整源码类型检查使用 `npm run typecheck`，测试使用 `npm test`；Windows verify.ps1 同时执行类型、lint、样式和测试。测试文件保留在源码模板中，不进入 dist/。test 参数选择测试环境配置，不表示运行测试用例。
