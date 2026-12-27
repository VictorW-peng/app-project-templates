# R1 · 用同源会话打通示例业务与管理往返

**平台已审阅，用户已授权实施，页面沿用用户确认的[交互原型](../prototype.html)。登录只输入账号和密码。** 先读[规格](../spec.md)、[共同契约](../design.md)、[前端规则](../../../react-frontend-template/AGENTS.md)、[模块契约](../../../react-frontend-template/docs/module-contract.md)及[业务开发标准](../../../react-frontend-template/docs/standards/frontend/ai-feature-development-standard.md)。仅写 `react-frontend-template/`。下文路径均相对此工程。原型与简报由另一位负责人交付，不改其文件。公共认证契约及 Java 导出归 [J1](01-java.md)。

## 实施顺序与文件

1. 可先按共同契约编写失败用例和 MSW、Playwright 测试响应，包含 Cookie 与真实错误结构。调整 `runtime-config/runtime-config.{local,test,production}.json`、`public/runtime-config.json`、`src/shared/config/runtime-config-schema.ts`，独立应用要求登录、同源 API、无默认授权。让 `auth.tokenStorage` 和平台注入退出独立登录链路。
2. 在 `src/base/auth/{auth-api.ts,auth-context.tsx,auth-events.ts,login-page/LoginPage.tsx}`、`src/bootstrap/{create-app-runtime.ts,create-query-client.ts}`、`src/shared/api/{http-client,api-error}.ts` 和 `src/base/errors/error-coordinator.ts` 统一处理 Cookie、浏览器写请求头、恢复、错误分类与身份清理。网页只发同源请求，禁止自动附 Bearer。首访无凭据也调 me，401/403 不盲重试。移除图片挑战查询、状态、字段、错误与测试替身，保留请求 ID、超时和 204 处理。
3. 在 `src/base/permissions/permission-runtime.ts`、`src/shared/hooks/use-permission.ts`、`src/shared/components/{auth-guard,permission-guard}/` 及必要的 `src/app/providers/` 订阅当前身份和权限。按确切权限码及 `*:*:*` 判断。身份变更清空 Query 和页面状态，禁止旧请求覆盖新身份。核对 `src/base/messaging/platform-runtime.ts` 的消息不能覆盖独立应用身份或授权。
4. 复用 `src/modules/home/` 作为可替换业务入口。在 `src/modules/members/`、`src/modules/roles/` 按 manifest、model、API、Query Hook、页面顺序实现。通过 `src/app/modules/{registry.ts,module-contract.ts,create-module-router.tsx}` 及 `src/app/shells/{AppShell,ShellLayout,UserMenu}.tsx` 接入。业务直接首屏，管理按权从用户菜单进入。管理页面有明确的返回业务操作。旧演示不占正式业务导航，避免固定工作台。模块不互相导入，壳不直接依赖业务组件。遵循独立原型和 [UI 标准](../../../react-frontend-template/docs/standards/frontend/ai-ui-design-engineering-standard.md)。
5. 使用 `src/shared/config/deployment-paths.ts`、`vite.config.ts`、`deploy/nginx/site.conf.template` 现有路径规则，验证根路径和子路径的请求、Cookie 和来源透传，仅修已证实缺口。更新 `docs/{guide,host-contract,module-contract,STATUS}.md`、受影响初始化说明与契约测试。禁止新增第二套客户端、路由、样式系统或代理服务。

## 验证与交接

- [x] 先跑 `npm run api:check`。J1 更新为 12 条路径、14 个操作且已删除图片挑战的导出就绪后，在 PowerShell 当前进程将 `OPENAPI_SOURCE` 指向 `../java-backend-template/app-server/target/openapi/system.json`，再运行 `npm run api:sync` 和 `npm run api:check`。核对 `openapi/openapi.json`、`src/generated/api/{index,types.gen}.ts` 和 `tests/unit/generated-api-contract.test.ts`，将旧 Python 示例断言替换为本批实际类型和路径。边界使用 Zod。只对提交快照自检不能证明与 Java 一致。
- [x] 更新 `tests/unit/` 的 auth、http-client、api-error、permission、routes、shells、配置与注册表用例，`tests/integration/` 覆盖登录、管理表单与失败状态，`tests/e2e/{mock-auth-backend.ts,app.spec.ts,deployment-paths.spec.ts,visual-accessibility.spec.ts}` 覆盖 A1–A7。测试可使用模拟服务，真实拒绝与审计须平台联验。含两标签同步、浏览器重开、切换后迟到响应、退出失败、无内容和无权区分、管理返回时撤权。
- [x] 按 [Windows 说明](../../../react-frontend-template/scripts/windows/README.md) 执行 `./service.ps1 verify`（api:check、类型、lint、lint:styles、npm test）、`npm run antd:lint`、`./service.ps1 build production`（含预算）、`npm run test:e2e`。核对桌面、窄视口、键盘与 axe，截图基线经确认后再更新。
- [x] 并行时仅视觉定版依赖原型，正式类型同步依赖 J1，真实会话和数据库验收依赖平台。若原型的示例数据或字段不同，交平台统一契约，禁止单端各自改名或在正式页面使用假数据。交付测试结果、来源版本、剩余差异及未测项。

## 2026-12-27 · 第二轮 R09、R10

- [x] R09。红测中甲退出失败后忽略乙的换人通知，旧操作会再次发出 logout。改为通知和手动重试均先复核 me，旧操作失效后不再发送退出。绿测覆盖改换成员、同一成员继续遮挡与手动重试、核验失败、迟到复核及错过通知。现有 me 只返回成员与剩余时长，无法原子锁定某次登录。
- [x] R10。红测中台账的 403 被归给成员页，切页未取消查询。现已贯通查询取消信号并按请求发起页处理拒绝。绿测覆盖取消、无法取消的旧响应、成员页继续操作、返回业务撤权与当前页面 403 清除数据。
- 两项原浏览器审例修复前均失败，修复后根路径模拟 E2E 22/22。未改认证操作、交互文案或限时。工程验证、已知边界与实测依赖见[验证记录](../react-verification.md)，真实服务复验由平台负责。

- 定向集成 20/20、生产预算通过。两次完整 verify 均在原开发示例复杂表单超时，Vitest 147/148。单跑同样超过 30 秒，未改动该示例及限时。

## 2026-12-26 · R1 前端交接

Windows 显式指定 J1 导出的 `system.json` 执行 `.\service.ps1 verify` 通过。控制器 21 项、OpenAPI 对比、类型、ESLint、stylelint、Node 52/52、Vitest 41 文件 142/142 均通过。jsdom 仍有样式解析警告。生产构建预算通过，Ant Design 检查仅报告原开发示例 7 处弃用。Playwright 根路径 19/19，子路径 1/1。详见[验证记录与 8 张预览](../react-verification.md)。本单勾选仅涵盖 React 实现与模拟验证。真实 Java、PG、服务端授权和审计、网关及派生应用由平台联验。未更新正式截图基线。
