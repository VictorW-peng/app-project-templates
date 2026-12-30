# React 前端基座使用指南

本目录是可插拔前端工程基座：登录认证、运行时配置、HTTP 客户端、错误协调、可观测、
嵌入协议和极简应用壳沉淀为基座层；业务能力一律以模块（`src/modules/<feature>/`）接入。
内置清透秩序蓝（Precision Hybrid）Agentic UI 设计系统与 6+6 白盒组件，统一适配 Java 应用后端（默认 `15011`）、Python 应用后端（`15012`）及轻量 Agent 同端口服务（`15016`）。
适合独立系统，也适合作为被第三方系统 iframe 嵌入的页面。

## 环境要求

- 开发与源码构建使用 Node.js 22–24、npm 10–11。Windows 先读[入口说明](../scripts/windows/README.md)，再用 `.\service.ps1` 加下方相同子命令。Linux 需 Bash、flock、setsid、procps、curl 和标准命令行工具。
- 独立网页默认对接 Java 应用后端（`http://127.0.0.1:15011`），亦可按所选后端形态通过代理配置对接 Python 应用后端（`15012`）或轻量 Agent 同端口服务（`15016`）。先由部署方按后端说明配置本地账号、允许的网页来源及 Cookie 路径。

## 安装与启动

```bash
bash service.sh install
bash service.sh start local
bash service.sh status
bash service.sh logs
bash service.sh restart test
bash service.sh stop
```

安装按项目 `.npmrc` 和锁文件执行 `npm ci`，可通过 `NPM_CACHE_DIR` 指定缓存。Linux 默认使用工程内 `.runtime/npm-cache`。切换系统后重新安装。
本地端口 15010。中断 `logs` 只停止跟踪。前台调试用 `run local`，中断时服务退出。Windows 仅启动 local/test。工作目录外调用时指定入口完整路径。
变更依赖、构建、验证或执行 `clean` 前先停止服务。清理保留配置、依赖、运行记录和日志。

## 在 VS Code 中启动

用 VS Code 打开本目录后，在集成终端执行 `code .` 确认工作区，然后运行
`bash service.sh start local`，浏览器打开 `http://127.0.0.1:15010/app`。

## 路由与页面

| 路由 | 说明 |
| --- | --- |
| `/login` | 本地账号密码登录，成功后复核当前会话 |
| `/app` | 只读产线工装台账，替换业务时保留此入口 |
| `/admin/members` | 成员管理，按权限开通账号、分配角色及停用或启用 |
| `/admin/roles` | 角色与权限，内置角色只读，普通角色可配置业务权限 |
| `/app/integrations` | 开发演示（native/iframe 适配器），仅开发构建注册 |
| `/app/reference-examples` | 开发样例，仅开发构建注册 |
| `/app/design-system` | Agentic UI 设计系统与 6+6 白盒组件交互样板间，仅开发构建注册 |
| `/embed` | 嵌入形态容器，仅 `embedMode=iframe` 时注册 |
| `/integration/manifest.json` | 第三方宿主接入清单 |

## 模块化开发

1. 新建 `src/modules/<feature>/` 并编写 `manifest.ts`（契约见 [模块契约](module-contract.md)）；
2. 在 `src/app/modules/registry.ts` 登记一行；
3. 路由守卫、应用壳、导航、身份事件由基座统一处理，模块不写样板；
4. 技术栈选型与页面交互遵循 [Agentic 应用前端技术栈与架构选型决策](standards/frontend/agentic-frontend-stack-decisions.md)、[Agentic 应用 UI/UX 设计系统规范](standards/ui/agentic-ui-design-system.md)、[白盒组件体系与样式工程规范](standards/frontend/whitebox-component-standard.md) 及 [AI UI 设计与样式工程标准](standards/frontend/ai-ui-design-engineering-standard.md)，可在开发态 `/app/design-system` 直观预览双主题、双密度与 6+6 白盒组件；
5. 页面实现先参考 `src/modules/reference-examples/`（仅 local 开发注册，不是真实业务值；样例覆盖运行时访问、状态反馈、校验和测试模式）。

## 认证

独立网页遵循[认证契约的网页扩展](../../standards/auth-contract.md)。三套环境均要求 `auth.required=true`、`permissions.localDefaults=[]`，省略 `auth.tokenStorage`。默认 `/api` 随应用路径派生，例如 `/orders/` 请求 `/orders/api/auth/me`，后端服务的 Cookie Path 也要设为 `/orders/api`。网关保留浏览器 Origin、Cookie、Set-Cookie、X-App-Client 和 X-Request-ID。

- HTTP 客户端仅同源发送网页请求，POST、PUT、PATCH、DELETE 带 `X-App-Client: browser`。HttpOnly 会话由服务端签发和撤销，脚本不保存令牌。
- 独立模式通过 `runtime.auth.session` 的 `login`、`logout`、`recheck` 操作会话。初次打开、登录成功、芯境成功落地、从浏览器往返缓存恢复或收到同应用同环境的标签通知时重新核验身份。模块通过 `runtime.auth.subscribe` 重置身份相关状态。
- 守卫须订阅 `session.getSnapshot()`，仅 `authenticated` 可展示受保护数据。核验失败用 `recheck()` 重试，退出失败保持遮挡并重试 `logout()`。登录请求完成后仍以复核结果决定导航。

切回窗口或从管理页返回业务不会额外请求 `/api/auth/me`。停留在页面上不轮询。连续 5 分钟没有操作后，首次点击或按键会触发一次后台核验，页面、滚动位置和未保存的编辑继续保留。核验期间新发起的受保护请求等待同一结果。账号、角色和权限都未变才继续执行。换人、授权变化、登录失效或核验失败时清除旧数据，不向新身份重放操作。服务端规定的登录期限不变，到期立即重新核验。

从右上角用户菜单进入获准的管理页。成员与角色入口分别要求 `system:user:list` 与 `system:role:list`，创建、修改及启停另按对应权限控制。普通角色可配置 `business:example:query`。角色权限和成员角色均以保存时的整组选择为准。业务接口仍逐次鉴权。远端撤权后，静止页面可能保留已显示的内容，直到下次请求被拒绝或重新核验。共享终端交接请从用户菜单退出并等待登录页出现。

## 派生后同步接口

先完成 Java 应用名称、`spring.application.name`、环境和网页路径配置。在派生的 Java 工程执行 `.\service.ps1 verify`，由 SystemOpenApiTest 重新导出 `app-server/target/openapi/system.json`。核对导出标题及 Cookie 名 `app_session_<应用标识>_<环境>` 与派生应用一致。前端不直接读写此 Cookie。然后在前端目录执行下列命令，按实际后端目录修改相对路径。

```powershell
$env:OPENAPI_SOURCE = '../java-backend-template/app-server/target/openapi/system.json'
npm run api:sync
npm run api:check
.\service.ps1 verify
```

一起检查 `openapi/openapi.json` 和 `src/generated/api/`，不要手改生成物。仅对本地快照运行 `api:check` 无法验证派生后端的名称与接口。

## 运行时配置

配置源是 `runtime-config/runtime-config.<env>.json`（local/test/production），构建时复制为
`dist/runtime-config.json` 并覆盖公开样例，开发服务按 `APP_ENV` 动态提供。schema 见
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
- iframe 内页面高度通过 `base/embed` 的 resize 上报同步，视口异常先查宿主 CSP；
- 嵌入形态下登录态优先来自 `acceptPlatformToken`，不依赖本地存储。

### 部署路由回退

BrowserRouter rewrite 规则：Nginx/网关需把应用根内未知路径回退到 `index.html`，
否则刷新子路由会 404；验收见 `tests/e2e/deployment-paths.spec.ts`。

## 验证

`bash service.sh verify` 执行原生控制器契约、OpenAPI、类型、代码、样式及单元和集成测试。独立验证默认使用 `OPENAPI_SOURCE=openapi/openapi.json`。以下列出各检查项，构建和浏览器测试分别执行。

```bash
npm run api:check
npm run typecheck
npm run lint
npm run lint:styles
npm test
bash service.sh build production  # 内含 npm run build
PUBLIC_PATH=/ npm run test:e2e
```

完整浏览器套件从站点根路径运行。`app.spec.ts` 和 `visual-accessibility.spec.ts` 直接访问 `/app` 等绝对路径。子路径部署另跑前缀用例，例如 `PUBLIC_PATH=/tools/ npm run test:e2e -- tests/e2e/deployment-paths.spec.ts tests/e2e/agent-drawer.spec.ts`。带侧栏的派生应用在两次运行前都设置 `PLAYWRIGHT_AGENT_DRAWER=1`，普通模板不设置。PowerShell 用 `$env:PUBLIC_PATH='/tools/'` 等设置当前会话变量后执行同一 npm 命令。

构建预算由 `build:budget` 守护：生产包不得包含 devOnly 模块；入口 ≤250KB、
最大 chunk ≤550KB、总量 ≤1,300,000B。

## 生产配置与部署

构建时设置 `PUBLIC_PATH`，例如 `PUBLIC_PATH=/orders/ bash service.sh build production`。构建环境省略时先取 FRONTEND_BUILD_ENVIRONMENT，其次读取可选的 `build.env`，缺省 production。产物中的 `PUBLIC_PATH` 和 `BUILD_ENV` 标记与页面匹配，变更路径需要重新构建。生产运行时只读取已构建路径。
配置随 `startup.json` 声明。开发可复制 `.env.example` 到 `.env.local`。命令与进程 `APP_ENV` 必须一致。显式进程值优先，其次为组件当前环境文件、声明中的安全默认。生产只读显式指定的 `APP_ENV_FILE` 或纯进程注入。UTF-8 文件使用逐行字面量赋值，保留特殊字符，重复键、未闭合引号和文件内选择器会阻断启动。私有文件不得提交或打包。 Vite 禁用自动读取，构建只接受公开 PUBLIC_PATH 与对应环境的浏览器配置。部署时提供 API_PROXY_TARGET，可选 AGENT_PROXY_TARGET。Nginx 可只读挂载 dist/runtime-config.json。仅放可公开信息，生产须有 app.env=production 且 permissions.localDefaults=[]。

Linux 原生生产依赖 Nginx（含 `/etc/nginx/mime.types` 和 `-e` 选项）、envsubst、jq，以及 HTTPS 上游所需的系统 CA。静态包无需 Node 和 npm，源码目录执行同一安装命令会编译前端。以服务用户执行，应用内 `.runtime/` 需可写。

```bash
bash service.sh install production
bash service.sh check production
bash service.sh run production
```

后台运行用 `bash service.sh start production`，配置、临时目录、PID 位于 `.runtime/nginx/`，控制器日志在 `.runtime/service.log`。不操作系统级站点。生产站点与镜像共用 `deploy/nginx/site.conf.template`，预检会校验生产配置并运行 `nginx -t`。启动健康检查访问当前前缀下的运行配置，不代表后端可用。

源码镜像构建不依赖 Git、应用清单或已有 dist。示例使用本地 Compose，默认只映射宿主回环地址。上游应填写容器可达的地址，默认使用宿主网关 15011，宿主仅监听回环地址的后端需另行配置可达入口。镜像内公开配置挂载位置为 `/app/dist/runtime-config.json`，预检命令为 `docker compose run --rm frontend check`。

```bash
PUBLIC_PATH=/orders/ docker compose up -d --build
docker compose ps
docker compose down
```

在获准使用的本机 Linux Docker 环境单独运行以下检查。测试通过宿主网络的临时回环端口启动模拟上游与前台 Nginx 容器，检查刷新、公开配置更新、缺失资源、请求体、403 与 Agent 流式响应，退出时停止本次容器。第二个参数必须与构建路径一致。

```bash
docker build -t frontend:local .
python3 tests/contract/nginx-smoke.py frontend:local /
docker build --build-arg PUBLIC_PATH=/orders/ -t frontend:orders .
python3 tests/contract/nginx-smoke.py frontend:orders /orders/
```

## 派生、升级与回退

独立复制源码、锁文件、配置、`scripts/`、`tests/`、`deploy/`、Docker 文件、`template.json` 与文档。保留隐藏的工程规则、公开启动声明 `startup.json` 和环境变量样例 `.env.example`，按引用复制认证契约并修订相对路径。排除依赖、`dist/`、运行记录、测试输出及私有文件 `.env.local`、`.env.test`、`.env.production`。

修改包名、锁文件元数据、启动声明中的项目身份、浏览器公开配置 `runtime-config/runtime-config.<env>.json`、接入清单和项目名断言。按[正式交付说明](delivery.md)创建 `application.json` 并记录模板基线。

升级前用旧版本入口停止已核实的实例并保留旧包和配置。无法确认身份时停止操作，核查外部目录发布任务，改为按标签生成的原生包或版本化 Compose 目录。原生升级失败时用当前版本入口停止该实例，切回旧目录和匹配的配置，先预检再启动。镜像回退使用旧版本部署目录重新检查与激活。复验登录、权限拒绝、子路由刷新与可选流式代理。

## 非目标

基座明确不做：SSR、micro-frontends 编排、全局状态库、第二套路由、动态菜单、
组织架构与多租户管理。需要 agent 能力时挂载 agent 对话模块（见宿主契约）。

### 开发容器

根开发组合选择 Dockerfile 的 development 阶段，显式传入 APP_ENV=local、公开 PUBLIC_PATH 与本服务代理目标。仅将本服务 .env.local 只读挂到 /run/config/local.env，由 APP_ENV_FILE 选择。Vite 以 UID 10001 运行，依赖预构建与临时配置仅写 node_modules/.vite 和 node_modules/.vite-temp。探针为公开路径下的 runtime-config.json。默认镜像仍为生产 Nginx，无 Node 工具链。
