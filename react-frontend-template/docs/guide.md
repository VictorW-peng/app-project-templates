# React 前端基座使用指南

本目录是可插拔 React 前端工程基座：认证、权限、运行时配置、HTTP 客户端、统一错误协调、可观测性、iframe 嵌入协议与应用壳沉淀在基座层，业务能力以独立模块（`src/modules/<feature>/`）接入。内置清透秩序蓝（Precision Hybrid）Agentic UI 设计系统与 6+6 白盒组件，统一适配 Java 应用后端（默认 `15011`）、Python 应用后端（`15012`）及轻量 Agent 同端口服务（`15016`），既适合作为独立 Web 系统，也可作为被第三方系统通过 iframe 嵌入的子页面。

## 环境要求

- 开发与源码构建需要 Node.js 22–24、npm 10–11。Windows 原生操作请先阅读 [Windows 入口说明](../scripts/windows/README.md)，使用 `.\service.ps1` 加下文相同的子命令；Linux 需要 Bash、`flock`、`setsid`、`procps`、`curl` 等标准命令行工具。
- 独立网页默认代理到 Java 应用后端（`http://127.0.0.1:15011`），也可按所选后端修改代理目标以对接 Python 应用后端（`15012`）或轻量 Agent 同端口服务（`15016`）。启动联调前，请先按后端文档准备好本地账号、允许的网页来源（Origin）与 Cookie 路径。

## 安装与启动

```bash
bash service.sh install
bash service.sh start local
bash service.sh status
bash service.sh logs
bash service.sh restart test
bash service.sh stop
```

- `install` 会严格依据项目 `.npmrc` 与锁文件执行 `npm ci`，可通过 `NPM_CACHE_DIR` 指定缓存目录（Linux 默认使用工程内 `.runtime/npm-cache`）。跨操作系统切换时需重新安装依赖。
- 本地开发服务默认监听端口 `15010`。前台调试可执行 `run local`（Ctrl+C 停止服务）；执行 `logs` 查看后台日志时，Ctrl+C 仅退出日志跟踪，不影响后台进程。Windows 原生模式仅支持启动 `local` 与 `test`。
- 变更依赖、执行构建、验证或 `clean` 前请先停止运行中的服务；`clean` 仅清理构建产物，保留环境配置、依赖目录、运行记录与日志。

## 在 VS Code 中启动

用 VS Code 打开本目录后，可在集成终端执行 `code .` 确认当前工作区，随后运行 `bash service.sh start local`（Windows 为 `.\service.ps1 start local`），在浏览器打开 `http://127.0.0.1:15010/app` 即可访问。

## 路由与页面

| 路由 | 说明 |
| --- | --- |
| `/login` | 本地账号密码登录页，登录成功后复核当前会话 |
| `/app` | 只读产线工装台账，派生业务替换主页面时保留此主入口 |
| `/admin/members` | 成员管理：按权限开通账号、分配角色以及启停成员 |
| `/admin/roles` | 角色与权限管理：内置角色只读，普通角色可配置业务权限 |
| `/app/integrations` | 开发演示（native / iframe 适配器），仅开发构建注册 |
| `/app/reference-examples` | 业务参考样例，仅开发构建注册 |
| `/app/design-system` | Agentic UI 设计系统与 6+6 白盒组件交互样板间，仅开发构建注册 |
| `/embed` | 嵌入形态容器，仅 `platform.embedMode=iframe` 时注册 |
| `/integration/manifest.json` | 第三方宿主接入清单 |

## 模块化开发

1. 在 `src/modules/<feature>/` 下创建模块目录并编写 `manifest.ts`（完整规则见 [模块契约](module-contract.md)）；
2. 在 `src/app/modules/registry.ts` 注册该模块；
3. 路由守卫、应用壳、导航栏与身份事件广播由基座统一处理，模块无需编写重复样板；
4. 技术选型与视觉规范遵循 [Agentic 应用前端技术栈与架构选型决策](standards/frontend/agentic-frontend-stack-decisions.md)、[Agentic 应用 UI/UX 设计系统规范](standards/ui/agentic-ui-design-system.md)、[白盒组件体系与样式工程规范](standards/frontend/whitebox-component-standard.md) 及 [AI UI 设计与样式工程标准](standards/frontend/ai-ui-design-engineering-standard.md)，开发态可在 `/app/design-system` 预览双主题、双密度与 6+6 白盒组件；
5. `src/modules/reference-examples/` 演示运行时访问、状态反馈、表单校验和测试。`devOnly` 模块按 `import.meta.env.DEV` 注册，`service.sh` 和 `service.ps1` 启动的 `local` 与 `test` Vite 开发服务器均可访问。生产构建会剔除这些模块。

## 认证与会话恢复

独立网页遵循 [应用认证契约](../../standards/auth-contract.md) 的网页会话规则。三套环境均要求 `auth.required=true`、`permissions.localDefaults=[]`，且省略 `auth.tokenStorage`。API 基址默认随应用部署路径派生（例如部署在 `/orders/` 时请求 `/orders/api/auth/me`），后端的 Cookie Path 须同步设为 `/orders/api`。网关必须透传 `Origin`、`Cookie`、`Set-Cookie`、`X-App-Client` 与 `X-Request-ID`。

- **请求渠道**：HTTP 客户端仅向同源发送请求，写操作（`POST`/`PUT`/`PATCH`/`DELETE`）自动附带 `X-App-Client: browser`。`HttpOnly` 会话由服务端签发与撤销，前端脚本不保存网页令牌。
- **会话生命周期**：独立模式通过 `runtime.auth.session` 提供的 `login`、`logout`、`recheck` 管理会话。页面初次打开、登录成功、芯境回调落地、浏览器往返缓存恢复或收到同应用同环境的跨标签通知时，基座会自动复核身份；模块通过 `runtime.auth.subscribe` 监听身份变化并重置自身状态。
- **守卫与防闪现**：页面守卫订阅 `session.getSnapshot()`，仅在 `authenticated` 状态展示受保护内容。复核失败时通过 `recheck()` 重试；退出失败时保持遮挡并重试 `logout()`。
- **静默复核策略**：切回浏览器窗口或从管理页返回业务页不会额外请求 `/api/auth/me`，页面停留期间也不轮询。连续闲置 5 分钟后，首次点击或按键会触发一次后台静默核验，同时保留当前页面、滚动位置与未保存编辑；核验期间新发起的受保护请求会等待同一核验结果。仅当账号、角色与权限均未变化时继续执行；一旦发现换人、权限变化、登录失效或核验异常，立即清理旧数据并终止重放。服务端固定的会话有效期到期后会立即重新核验。
- **管理入口与权限**：右上角用户菜单按权限动态展示管理入口（成员管理需 `system:user:list`，角色管理需 `system:role:list`），创建、修改与启停再按各自操作权限控制。业务接口由后端逐次鉴权；共享终端交接时，应通过用户菜单退出并等待登录页出现。

## 派生后同步接口

派生项目先完成后端应用名称、`spring.application.name`、运行环境与网页路径配置。以 Java 后端为例，先在后端目录执行 `.\service.ps1 verify`，由 `SystemOpenApiTest` 导出 `app-server/target/openapi/system.json`，确认导出标题及 Cookie 名（`app_session_<应用标识>_<环境>`）与派生应用一致（前端不直接读写该 Cookie），再在前端目录执行同步。

以下路径适用于维护仓的相邻 Java 模板。派生项目将 `OPENAPI_SOURCE` 指向真实后端导出文件，芯境另用 `XINJING_OPENAPI_SOURCE`。未指定基础来源时只自动识别相邻 `backend/` 下的 Python 工程，没有该工程时使用已提交快照。

```powershell
$env:OPENAPI_SOURCE = '../java-backend-template/app-server/target/openapi/system.json'
npm run api:sync
npm run api:check
.\service.ps1 verify
```

同步完成后一并检查并提交 `openapi/openapi.json` 与 `src/generated/api/`，切勿手改生成物。仅对本地旧快照运行 `api:check` 无法验证派生后端的实际接口名称与契约。

## 运行时配置

浏览器公开配置存放在 `runtime-config/runtime-config.<env>.json`（`local`/`test`/`production`）。构建时会复制为 `dist/runtime-config.json` 并覆盖公开样例，开发服务则按当前 `APP_ENV` 动态返回。字段定义与校验规则见 `src/shared/config/runtime-config-schema.ts`，字段变更时须同步更新三份 JSON 与对应测试。

独立网页在 `auth.loginMode=xinjing` 时用 `auth.localLoginEnabled` 控制本地登录入口，只有显式 `true` 才展示。实际准入由后端决定。

## 嵌入第三方系统

当本应用需要被第三方系统以 `iframe` 方式嵌入时：

1. 将运行配置中的 `platform.embedMode` 设为 `iframe`，基座会自动注册 `/embed` 路由；
2. 跨窗口 `postMessage` 通信同时校验精确 `origin allowlist` 与 Zod schema；
3. 宿主可通过 `runtime.auth.acceptPlatformToken` 注入已有平台登录态；
4. 第三方宿主可通过 `/integration/manifest.json` 获取标准接入清单。

### 嵌入调试

- 各环境按实际宿主填写 `platform.postMessageOriginAllowlist`，精确匹配协议、主机和端口。生产白名单（`production origin allowlist`）默认空，接入前须显式配置可信来源。
- 只有 `local` 嵌入模式允许非空 `permissions.localDefaults`。独立网页和其他环境保持空数组。
- iframe 内页面高度通过 `base/embed` 的 resize 上报与宿主同步，若视口异常请优先检查宿主 CSP；
- 嵌入形态下的登录态优先来自 `acceptPlatformToken`，不依赖本地持久化存储。

### 部署路由回退

BrowserRouter rewrite 规则要求 Nginx 或网关把应用根前缀下的未知页面路径回退到 `index.html`，否则刷新前端子路由会返回 404；相关验收用例见 `tests/e2e/deployment-paths.spec.ts`。

## 验证与构建预算

执行 `bash service.sh verify` 会依次运行原生控制器契约、OpenAPI 一致性、TypeScript 类型检查、ESLint、Stylelint 以及单元与集成测试（独立验证默认读取 `OPENAPI_SOURCE=openapi/openapi.json`）。各分项检查、生产构建与浏览器端到端测试如下：

```bash
npm run api:check
npm run typecheck
npm run lint
npm run lint:styles
npm test
bash service.sh build production  # 内含 npm run build
PUBLIC_PATH=/ npm run test:e2e
```

完整浏览器套件默认从站点根路径运行（`app.spec.ts` 与 `visual-accessibility.spec.ts` 直接访问 `/app` 等绝对路径）。子路径部署可单独运行前缀用例：

```bash
PUBLIC_PATH=/tools/ npm run test:e2e -- tests/e2e/deployment-paths.spec.ts tests/e2e/agent-drawer.spec.ts
```

带 Agent 侧栏的派生应用在上述两次运行前需设置 `PLAYWRIGHT_AGENT_DRAWER=1`，普通基座无需设置。PowerShell 中可通过 `$env:PUBLIC_PATH='/tools/'` 设置当前会话变量后再执行命令。

生产 `build` 利用注册表的 `import.meta.env.DEV` 分支剔除 `devOnly`，需另查产物内容。`build:budget` 检查未压缩 JS 体积，入口上限 `250,000 B`，基础单块 `550,000 B`，基础包总量 `1,300,000 B`。

## 生产配置与部署

### 构建路径与环境变量

构建时通过 `PUBLIC_PATH` 指定站点前缀（例如 `PUBLIC_PATH=/orders/ bash service.sh build production`）。构建环境未显式传入时，依次读取 `FRONTEND_BUILD_ENVIRONMENT`、可选的 `build.env`，缺省为 `production`。构建产物中的 `PUBLIC_PATH` 与 `BUILD_ENV` 与页面静态绑定，调整路径需重新构建。

工程环境配置由 `startup.json` 声明（开发样例见 `.env.example`），按“进程显式值 > 当前环境私有文件 > 声明安全默认值”生效，生产环境仅接受进程注入或显式指定的 `APP_ENV_FILE`。Vite 已禁用自动读取 `.env`，构建仅注入公开的 `PUBLIC_PATH` 与对应环境的浏览器公开配置；部署时需提供 `API_PROXY_TARGET`，按需配置 `AGENT_PROXY_TARGET`。Nginx 支持只读挂载 `dist/runtime-config.json`（仅存放可公开信息，生产须保证 `app.env=production` 且 `permissions.localDefaults=[]`）。

### Linux 原生生产运行

Linux 原生生产运行依赖 Nginx（需包含 `/etc/nginx/mime.types` 且支持 `-e` 选项）、`envsubst`、`jq` 以及访问 HTTPS 上游所需的系统 CA。使用正式原生静态包时无需 Node.js 与 npm；在源码目录执行 `install production` 会先编译前端产物。请使用服务账号运行并确保工程内 `.runtime/` 可写：

```bash
bash service.sh install production
bash service.sh check production
bash service.sh run production
```

后台运行可使用 `bash service.sh start production`。运行期间 Nginx 配置、临时文件与 PID 均保存在工程内 `.runtime/nginx/`，控制器日志位于 `.runtime/service.log`，不触碰操作系统级 Nginx 站点。原生生产与容器镜像共用 `deploy/nginx/site.conf.template`，`check production` 会校验配置并执行 `nginx -t`。

### 容器运行与 Nginx 冒烟验证

容器镜像可直接从源码构建，无需预先生成 `dist/` 或准备 `application.json`。本地 `compose.yaml` 默认仅绑定宿主机回环地址，代理上游地址需在容器内可达（默认指向宿主网关 `15011`）。生产公开配置在容器内的挂载点为 `/app/dist/runtime-config.json`，预检命令为 `docker compose run --rm frontend check`：

```bash
PUBLIC_PATH=/orders/ docker compose up -d --build
docker compose ps
docker compose down
```

在获准使用的本机 Linux Docker 环境中，可运行 `nginx-smoke.py` 验证子路由刷新、公开配置更新、404 静态资源、请求体限制、403 与 Agent 流式代理（第二个参数须与镜像构建的 `PUBLIC_PATH` 一致）：

```bash
docker build -t frontend:local .
python3 tests/contract/nginx-smoke.py frontend:local /
docker build --build-arg PUBLIC_PATH=/orders/ -t frontend:orders .
python3 tests/contract/nginx-smoke.py frontend:orders /orders/
```

### 开发容器阶段

多组件根开发 Compose 会选用 `Dockerfile` 的 `development` 阶段，显式传入 `APP_ENV=local`、公开 `PUBLIC_PATH` 与代理目标，并将本服务 `.env.local` 只读挂载到 `/run/config/local.env`（通过 `APP_ENV_FILE` 指定）。容器内 Vite 以 UID `10001` 运行，依赖预构建与临时缓存仅写入 `node_modules/.vite` 与 `node_modules/.vite-temp`，健康探针检查公开路径下的 `runtime-config.json`。默认镜像目标仍为不含 Node 工具链的生产 Nginx。

## 派生与回退

派生时完整复制源码、锁文件、配置、`scripts/`、`tests/`、`deploy/`、Docker 文件、`template.json`、`startup.json`、`.env.example` 与文档。另将 `standards/auth-contract.md` → `standards/agent-access-v1.md` → `standards/agent-access-v1.json` 整条依赖链复制到目标根目录，重建 `standards/README.md` 并修正相对链接。排除 `node_modules/`、`dist/`、运行记录、测试输出与三套私有环境文件。

随后定点更新 `package.json` 及锁文件项目名、`startup.json` 中的项目身份、`runtime-config/runtime-config.<env>.json`、`public/integration/manifest.json` 与名称断言，并按 [正式交付说明](delivery.md) 创建 `application.json` 记录模板基线。

升级或回退时，先通过当前版本的 `service.sh stop` 停止实例并保留旧版本产物与配置；若需回退，切回旧版本目录与匹配配置，先执行 `check` 再启动（镜像部署使用旧版 Compose 目录重新预检并激活），并复验登录、权限拒绝、子路由刷新与可选流式代理。

## 非目标

本前端基座明确不覆盖以下能力：SSR、micro-frontends 编排、全局状态库、第二套路由、动态菜单、组织架构与多租户管理。需要 AI 对话能力时，请按 [宿主契约](host-contract.md) 挂载 Agent 对话模块。
