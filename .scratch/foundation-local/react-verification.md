# R1 · React 独立网页交付与验证

2026-12-26，Windows，Node.js 24.18.0，内嵌子模块 `app-project-templates` 的 `master` 工作区。对应 [02-react](issues/02-react.md)。报告中的浏览器用例使用受控响应和模拟账号，不代表真实 Java、PG、网关或派生应用联验。

## 2026-12-27 · 复杂表单测试超时复核

仅修改 `tests/integration/reference-examples.test.tsx` 中的复杂表单用例、工程状态和本记录。其余用例与本轮开始时逐字比对一致。未改应用、R09/R10、依赖、构建设置、接口、快照、生成物或任何超时。

- 前次两次完整验证 147/148，复杂表单分别为 30,983 和 31,005 毫秒，单跑 30,065 毫秒。本次只在该用例临时加入 `performance.now()` 分段计时，原交互耗时 28,185 毫秒，接近 30 秒上限，说明耗时有波动。
- 本次计时中，整页查找“复杂表单”标签耗时 1,858 毫秒，点击 1,411 毫秒，7 次字段标签查询合计仅 138 毫秒。6 次逐字输入与 1 次清空合计 22,027 毫秒，其中标题 5,140 毫秒、用途说明 3,761 毫秒。标题逐次触发校验，明细变化由 Form.useWatch 监听。计时包含用户事件及处理开销，未单独测量 React 渲染时间。
- Windows，Node.js 24.18.0。定向命令为 `.\node_modules\.bin\vitest.cmd run tests/integration/reference-examples.test.tsx --reporter=verbose -t 'complex master-detail form'`，去掉 `-t` 过滤后运行全文件。每次执行 `.\service.ps1 verify` 前均在当前进程设置 `$env:OPENAPI_SOURCE='../java-backend-template/app-server/target/openapi/system.json'`，核对 J1 导出的 12 条路径、14 个操作与公开快照一致。
- 初次限定标签的角色查询范围，保留可访问名称断言，将标题和用途说明改为 userEvent 粘贴并校验回显。定向 24,497 毫秒，全文件 5/5，复杂表单 21,656 毫秒。首次完整验证 147/148，复杂表单通过，权限异常矩阵 12,657 毫秒超时。原样重跑 144/148，同文件 CRUD、工作流、复杂表单和权限异常矩阵分别耗时 11,606、10,057、58,347、13,106 毫秒，均超时。复杂表单再单跑 32,287 毫秒，也超时。
- 最终将归属部门和资源名称也改为点击后整段粘贴，逐项核对四个输入框的显示值。申请人仍逐字输入，清空单价后直接在已聚焦的控件键入 128000，保留预算合计 ¥128,000 的断言。已移除临时计时。定向通过，耗时 22,407 毫秒。

- 最终表单在全文件中 27,999 毫秒通过，全文件 4/5，工作流 11,561 毫秒超时。Windows 完整验证控制器 21 项、OpenAPI、类型、ESLint、stylelint、Node 52 项均通过，Vitest 146/148，复杂表单通过，CRUD 与工作流分别为 10,576 和 10,757 毫秒。耗时存在明显波动，不能据此承诺稳定通过。
- 后续经平台扩大授权，仅在同文件复用局部标签查询并缩小管理权限开关的查找范围。剩余检查合并到第二批，保留全部限时、动作和断言。未连接真实服务。

- 后续[第二批完整验证](../foundation-agent/react-verification.md)中 Vitest 155/155，含本文件全部 5 项，原时限不变。

## 2026-12-27 · 第二轮复审 R09、R10

本轮在改名后的 `main` 工作区，只改 React 交互链路、测试及记录。沿用 4 个认证操作，未修改 Java、Cookie、公开契约、界面文案和原型。平台此前已在真实环境预验首批主流程，本轮修复仍需平台复验。

### R09 · 退出失败后其他标签换人

- 红。标签甲退出收到 500，乙成功退出后改用另一成员登录。控制甲的 me 响应，乙已换人而甲仍停在“重试退出”。原实现拒绝复核，手动重试再次调用 logout，漏收广播时同样会作用于共享 Cookie 的新登录。
- 修复。`src/base/auth/browser-session.ts` 允许遮挡期间接收复核通知。AuthGuard 和 UserMenu 传入触发操作的会话快照。失败后手动重试先请求 me，仅同一成员、同一快照且复核未被更新的请求取代时才发送退出。原成员仍在线或无法核验时继续遮挡。确认 401 后转为匿名，确认不同成员后按新身份重建授权。广播只触发 me，不自动发退出。
- 绿。验证两标签换人后原重试消失、旧数据不可见、乙刷新仍是新账号，两标签合计仅原两次退出请求。补测原成员手动重试、漏收通知、复核失败、旧回包晚于换人和旧操作再次触发。
- 边界。当前 me 没有单次登录标识。如果同一成员退出后又登录且甲未观察到中间的 401，前端无法区分这两次登录。me 与退出是两次请求，两者之间并发更换 Cookie 无法靠前端提供原子保证。此处未改变接口。

### R10 · 旧页面的拒绝响应

- 红。台账挂起，进入仍获授权的成员页后才返回台账 403。原查询未取消，成员页被标成拒绝并出现全局权限提示。集成测试记录到原路径 `/orders/app` 被错误替换为 `/orders/admin/members`。
- 修复。台账、成员、角色和权限目录的查询沿用 React Query 的 AbortSignal，传至统一 HTTP 客户端。HTTP 在请求发起时记录页面路径。未取消的真实 403 仍清缓存并复核 me，拒绝标志归发起页，旧页提示不覆盖当前页面。401 的身份失效处理保持不变。
- 绿。覆盖查询卸载时中止、旧响应迟到、保留成员访问权、返回业务时核验台账已撤权及当前台账 403 时撤下已有内容。

### 本轮检查

Windows，Node.js 24.18.0。初次复现时两项浏览器用例和四项新集成测试失败。修复并增加保护用例后在前端工程执行以下检查。

- `.\node_modules\.bin\vitest.cmd run tests/integration/browser-session.test.ts tests/integration/local-app.test.tsx --reporter=verbose` 通过 20/20。两标签、当前 403、旧请求和原有退出用例定向 Playwright 通过 4/4。补充当前页面显示过数据后撤权的测试后，`npm run test:e2e -- --workers=2` 通过 22/22。使用已确认空闲的 127.0.0.1:18081 临时服务和受控 API。
- 显式指定 `OPENAPI_SOURCE=../java-backend-template/app-server/target/openapi/system.json` 后执行 `.\service.ps1 verify`。首次检查发现广播测试中的对象别名不符合 lint，改为与既有用例一致的数组记录。随后两次完整运行的控制器 21、API 对比、类型、ESLint、样式与 Node 52 项通过，Vitest 均为 147/148，**完整门禁未通过**。唯一失败为未改动的 `tests/integration/reference-examples.test.tsx:70` 复杂表单用例，分别耗时 30,983 和 31,005 毫秒。单独执行 `.\node_modules\.bin\vitest.cmd run tests/integration/reference-examples.test.tsx -t 'complex master-detail form' --reporter=verbose` 同样超时，耗时 30,065 毫秒。保留原有 30 秒时限与断言。仍有 jsdom 样式解析提示。
- `.\service.ps1 build production` 和预算通过。入口 30,001 B，最大分块 338,488 B，JS 合计 780,660 B。未改依赖或生成物。确认临时端口已释放，通过工程 `clean` 清理本轮 dist 和 test-results。真实 Java 与 PostgreSQL 的两条时序由平台复验。

## 02R-B · 初次交付

- 独立入口从 me 核验开始。账号与密码登录后再次核验，只有当前服务器确认的身份可访问数据。清理旧登录挑战、请求、字段、错误、测试替身和临时登录令牌类型。独立网页不保存脚本凭据。退出失败保持遮挡，可重试退出。跨标签消息只通知复核。
- `src/app/{modules,shells}` 注册单顶栏、用户菜单、受保护的管理路由及返回地址。仅回到注册过的站内业务位置，保留查询和锚点，跨管理与业务边界时先复核。保护请求 403 后清除旧内容并复核，在同一页面展示拒绝，避免授权未变化时自动循环请求。
- `src/modules/{home,members,roles}` 分别提供可替换台账、成员管理和角色与权限。按当前用户、操作权限与只读标记保护成员，角色选项按服务器授权分页读取，内置角色不可编辑。普通角色按服务器目录配置。处理重复、初始角色、整组清空、停用及重新启用确认、未保存离开确认、空态和拒绝。表单密码不进入 Query 或 Mutation 缓存。
- `src/base/auth`、`src/shared` 和 `src/styles` 复用统一会话、HTTP、Zod 边界、Query、Ant Design 和现有样式变量。配置与快照随工程维护。使用说明见[前端指南](../../react-frontend-template/docs/guide.md)。派生后从该应用的 Java 导出更新标题、Cookie 名和前端快照。保留初始化器所需的真实应用名与路径断言。
- 仅改 React 工程、工单、此报告及预览图。协调者修改的 AGENTS.md 和并行工作均保留。未改原型、Java、公共契约、其他模板、父仓、私有配置、依赖或锁文件。未暂存、提交、推送或接库。

## 复现与证据

在 `react-frontend-template` 下执行。旧快照基线 `npm run api:check` 通过。先写失败用例，定向运行登录、路由、生成契约及本地应用集成测试共 6 失败、8 通过，接入后相关 7 文件 21 项通过。再补成员、角色冲突与只读校验，本地应用文件 5 项通过。

```powershell
$env:OPENAPI_SOURCE='../java-backend-template/app-server/target/openapi/system.json'
npm run api:sync
npm run api:check
.\service.ps1 verify
npm run antd:lint
.\service.ps1 build production
npm run test:e2e -- --workers=2
$env:PUBLIC_PATH='/orders/'
npm run test:e2e -- --workers=2 tests/e2e/deployment-paths.spec.ts
```

- 显式 Java 来源的生成及对比通过。system 组为 12 条路径、14 个操作。LoginRequest 仅 username、password，BrowserLogin 仅 user、expires_in。未手改快照与类型。工程检索无旧登录挑战残留。
- 中途首次完整验证的 Node 规则把 Ant Design 确认函数别名判为浏览器原生调用，已改名。随后验证 Node 52/52，Vitest 141/142，开发示例工作流测试用时 11.23 秒，超过原 10 秒。沿用第一段的范围限定，进一步先定位唯一文本再在候选控件父级按角色和可访问名称校验。保留完整页面、全部输入与点击、只读禁用和原超时。定向 CRUD 5.48 秒、工作流 7.15 秒。调试计时均移除。
- 最终Windows 显式指定 J1 导出的 `system.json` 执行 `.\service.ps1 verify` 通过。控制器 21 项、OpenAPI 对比、类型、ESLint、stylelint、Node 52/52、Vitest 41 文件 142/142 均通过。jsdom 仍有样式解析警告。未放宽测试、超时或构建预算。
- `npm run antd:lint` 返回 0，7 处弃用提示均来自既有 reference-examples。生产预算通过，入口 29,717 B，最大分块 338,488 B，JS 合计 780,276 B。构建清单未见开发示例。Vite 提示将来原生配置加载器对无扩展名 import 的要求。
- 首轮 Playwright 18/18。补来源校验、迟到响应和管理往返后，根路径 19/19、额外 `/orders/` 1/1。每次先查端口，Playwright 临时使用回环 18081。模拟服务仅在测试目录，校验写请求 Origin 和 X-App-Client、无 Authorization、Cookie 的 HttpOnly 和路径。覆盖登录、错密及停用、开通、分配、角色授回、退出换人、两标签同步、失败遮挡、迟到响应、拒绝和空态。用新浏览器上下文加载内存持久 Cookie 模拟重开，以浏览器时钟推进至 71 小时、最后 20 分钟和 72 小时。未验证真实后端固定截止时刻及多独立会话失效。
- 5 个页面 axe 未发现 serious 或 critical，键盘 Tab 和 Enter 进入用户菜单通过。桌面及窄屏无页面横向溢出，成员表在卡片内滚动。首轮设置 `REACT_PREVIEW=1` 生成并逐张核对预览，未更新正式截图基线。

| 页面 | 1440 × 900 | 390 × 844 |
| --- | --- | --- |
| 登录 | [桌面](react-preview/login-desktop.png) | [窄屏](react-preview/login-narrow.png) |
| 台账 | [桌面](react-preview/ledger-desktop.png) | [窄屏](react-preview/ledger-narrow.png) |
| 成员管理 | [桌面](react-preview/members-desktop.png) | [窄屏](react-preview/members-narrow.png) |
| 角色与权限 | [桌面](react-preview/roles-desktop.png) | [窄屏](react-preview/roles-narrow.png) |

- 本轮产物由工程入口 `.\service.ps1 clean` 清理，保留预览和原有依赖。此前依赖目录缓存沿用协调者安排统一处理。

## 仍待平台验收

- 使用真实 Java、PG 与派生项目核验 DBA 预置、真实 401/403/审计、会话跨重启与关闭持久化、撤销、Bearer 及混合凭据拒绝、网关转发和生产 HTTPS。未验 Linux、镜像与正式发布。未修改原有独立的 `tests/contract/import-boundaries.test.mjs`，单跑仍失败。既有注册表、EmbedRoute 引用和正则误命中的 App、AppShell 共四处，未接入 npm test 或 verify。

## 第一段历史记录（早于本次 Java 导出）

2026-12-26，内嵌 `app-project-templates` 的 `master` 工作区。仅涉及 [R1](issues/02-react.md) 的非视觉实现，未改页面、路由、示例模块、原型、公共契约、Java 或 AGENTS.md，未暂存或提交。未启动常驻服务、接库或调用真实应用。

## 实现与自审

- `src/base/auth/{auth-api,auth-events,browser-session}.ts`、`auth-context.tsx` 和 `src/bootstrap/create-app-runtime.ts` 负责独立网页会话。按 Java 生成类型与 Zod 严格校验浏览器响应，登录、启动、焦点恢复、缓存页恢复、跨标签和到期都以 me 核验。BroadcastChannel 按应用和环境隔离，只发复核通知。只使用服务端 HttpOnly 会话，不读写网页脚本令牌。
- `src/shared/api`、`src/base/errors` 和 `create-query-client.ts` 负责同源请求、浏览器标记、超时、请求 ID、204、两种错误结构与取消。错密留表单，受保护请求身份失效清空身份，403 清缓存并复核。核验与退出失败保持无授权，未确认退出只允许重试退出。切换期间中止请求并在读取响应后检查信号，移除旧 Query 与 Mutation。独立模式不接受平台注入，`useCan` 随会话更新，仅认确切权限及 `*:*:*`。
- 三环境与公开样例的默认 API 为 `/api`，部署子路径仍由 `deploymentPaths` 派生。独立模式强制登录、无默认授权、不配 `auth.tokenStorage`。说明见[工程指南](../../react-frontend-template/docs/guide.md)、[宿主契约](../../react-frontend-template/docs/host-contract.md)和[模块契约](../../react-frontend-template/docs/module-contract.md)。

## 复现

Windows，Node.js 24.18.0。工程没有旧 node_modules，先执行工程安装脚本。旧快照基线通过后，第一批定向用例 15 项失败，第二批 7 项失败，覆盖网页响应、浏览器头、权限、错误分类及会话时序。自审新增用例复现了平台上下文覆盖、旧 Mutation 错误污染、未核验时发起业务写请求和 Query 清理丢失 401 全局动作，修复后两份新集成测试共 10 项通过。

在 `react-frontend-template` 下按 [J1 实测导出](java-verification.md) 运行以下命令。Java 并行补齐密码与角色数组约束后首次 verify 检出快照差异，已从更新后的 13 条路径、15 个操作重新生成并对比。未手改生成内容。

```powershell
$env:OPENAPI_SOURCE='../java-backend-template/app-server/target/openapi/system.json'
npm run api:sync
npm run api:check
.\service.ps1 verify
npm run antd:lint
```

## 首轮验证结果

- 最新 Java 导出与生成快照一致。`.\service.ps1 verify` 中 Windows 控制器 21 项、api:check、TypeScript、ESLint、stylelint 和 Node 52 项通过。Vitest 39/40 文件通过，134/136 项通过，整条 verify 返回失败。唯一失败文件 `tests/integration/reference-examples.test.tsx` 的 CRUD 搜索和工作流筛选超过各自 10 秒上限。原配置单文件复跑 3/5，仍为这两项，分别 11.27 秒和 11.44 秒。未调整超时、示例或检查规则，未核实改动前环境的耗时。jsdom 另报样式解析警告。
- `npm run antd:lint` 返回 0，未修改的示例模块有 7 处已废弃属性警告。安装时 npm 对锁定依赖报告 30 个风险提示，未评估或改锁文件。前端差异空白及变更文档相对链接已检查。
- 已保留安装依赖和工程控制状态。核对缓存目录无重解析点后，PowerShell 清理命令被执行策略拦截（blocked by policy），本次生成的 node_modules/.vite、.vite-temp、.cache/jiti 仍在依赖目录内。

## 02R-AF · 两项示例集成测试超时复核

本次只改 `react-frontend-template/tests/integration/reference-examples.test.tsx`、`react-frontend-template/docs/STATUS.md` 和本记录。保留示例组件、会话实现、依赖和原始门禁，缓存按平台安排统一处理。

- 在工程目录用 `.\node_modules\.bin\vitest.cmd run tests/integration/reference-examples.test.tsx -t 'searchable CRUD|workflow filtering' --reporter=verbose` 复现。两项原测试分别用时 11.23 秒、11.79 秒，均触发 10 秒超时。
- 临时按步骤计时。CRUD 搜索与新增按钮的全页角色查询分别用时 5.07 秒、2.67 秒，工作流搜索与切换只读按钮分别用时 4.13 秒、2.89 秒。两次点击查询后的结果文本查找仅 6 毫秒、8 毫秒。Testing Library 的角色查询要计算候选按钮的可访问名称，全页查询会一并处理表格行操作。
- 两个场景只挂载 QueryClientProvider 与示例页，使用内存数据，没有启动会话运行时。仅在测试中临时换用 HEAD 版 createQueryClient，仍为 11.37 秒、10.90 秒，均超时。结果支持本机 jsdom 全页按钮查找开销是主要慢点，未发现 R1 会话引发回归。计时与对照代码已移除。
- 最终用 `within` 将按钮查询限定到搜索框所在工具栏和审核状态筛选所在操作区。保留完整页面、原始输入、点击、筛选前后文本、按钮角色和名称、权限禁用断言、两项 10 秒超时。定向两项通过，分别用时 5.86 秒、7.13 秒。去掉 `-t` 复跑全文件 5/5 通过，两项分别用时 6.53 秒、8.10 秒。
- 显式使用上述 Java 导出执行 `.\service.ps1 verify` 返回 0。控制器 21 项、api:check、TypeScript、ESLint、stylelint、Node 52/52、Vitest 40/40 文件共 136/136 项通过，仍有 jsdom 样式解析警告。未执行构建、E2E 或真实服务联验。
