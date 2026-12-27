# R2 · 按需挂载助手并交付 React 组合锁

负责 [A1、A3–A6](../spec.md) 的宿主部分。按[设计](../design.md)、[前端规则](../../../react-frontend-template/AGENTS.md)、[模块契约](../../../react-frontend-template/docs/module-contract.md)与[宿主契约](../../../react-frontend-template/docs/host-contract.md)实施。可先用假模块、MSW 和模拟流，不依赖 J2 启服。除组合锁外，以下路径相对 `react-frontend-template/`。

## 文件归属与顺序

1. **R13** 修改 `src/modules/roles/{model/role.ts,api/roles.ts,RolesPage.tsx}`，按 `GET /api/admin/permissions` 返回的业务 code、label 渲染，去掉台账字面量限制。仅提交当前目录内确切勾选值。拒绝重复、非业务码及通配，不因目录缺失静默清空旧授权。沿用只读角色保护。
2. 在 `src/app/modules/{module-contract.ts,registry.ts,create-module-router.tsx}` 定义 `businessSlot?: { component: ModuleComponentLoader, permission: PermissionName }`，只在注册表接入模块。`src/app/shells/AppShell.tsx` 在业务区域独立于台账授权挂载槽，无注册即无按钮与占位。台账默认右侧滑出，不改 `HomePage`、管理路由与返回校验。独立页按选项注册路由和导航，内嵌、悬浮按原型选槽，按 `business:agent:use` 守卫。
3. `src/app/modules/ModuleIdentityBridge.tsx` 复用 `src/base/auth/{browser-session.ts,auth-events.ts}`。退出或换人开始时先通知已挂载模块失效，登录、退出、切换和恢复失败沿用现有事件。模块调用 `resetChatIdentity()`，中止旧流并隔离迟到响应。401 重验宿主，403 仅处理相应拒绝，409 `viewer_changed` 清理旧绑定并复核，503 显示不可用。不得由旧响应登出新身份。 对话模块向 `ChatProvider` 传 `onIdentityInvalidated(reason)`，只接受当前身份的 `unauthenticated` 或 `viewer_changed`，经 `useAppRuntime()` 取 `runtime.auth.session?.recheck()`。独立页在 Provider 内给 `ChatPage` 传入含子路径的 `home`。
4. `vite.config.ts`、`deploy/nginx/{site.conf.template,start.sh}`、`src/shared/config/deployment-paths.ts` 对齐根路径和子路径。规范化后先拒绝内部路径、MCP 及改写后的同类路径，剥离服务头。`<base>api/agent/` 优先于通用 API，缺目标不转普通后端。保留 Cookie 或 Bearer、Origin、`X-App-Client`、`X-Chat-Viewer`、`Last-Event-ID` 和请求 ID，流式禁缓冲、禁缓存。聊天传输用同源 `baseUrl=<base>api/agent`，`getAuthHeaders` 只加网页标记，不读 Cookie 或保存令牌。

## 交给初始化器

- R2 在本仓 `combinations/react-agent/` 维护完整 `package.json`、`package-lock.json`，以宿主版本和 Agent [直接依赖及类型](../../../../agent-service-template/test-host/package.json)为准，共用 React/DOM。无聊天继续用原宿主清单和锁。更新 `docs/{module-contract,host-contract,STATUS}.md`。
- 初始化器负责人改 `skills/biz-init/scripts/project_init/` 下 `plan.py` 区分服务与入口，`source.py` 只在选 UI 时取组合目录及 Agent `frontend-module/`。`exporters/manifest_exporter.py` 在写项目名和版本前选配对文件，保持锁根一致。`wiring.py` 及 `AgentModuleManifest.ts`、`AgentModuleRoute.tsx` 将模块装入派生项目 `src/modules/agent/`，同时注册 DEV 和生产分支，复用同一个 `ChatProvider`、绑定和四种现成组件。`root_assets.py` 移除单补 react-markdown 的指导。新建、追加、升级、体检均不在线刷新锁，不覆盖定制页、渲染器或冲突文件。

## 验收与依赖

- [x] 扩展 `tests/{unit,integration}/`、`tests/contract/proxy-declarations.test.mjs` 和 `tests/e2e/`。测两权独立增删、混入管理项拒绝、入口按权出现、账号切换和流重连、管理往返、窄屏键盘收起及焦点归还。覆盖根路径和 `/tools/`，仅 API 与未选 Agent 均无聊天导入或依赖。
- [x] 等首批 R09/R10 修复完成增量复审再整合会话文件，回归跨标签退出和迟到响应。按交叉评审补充 R14。同身份聚焦复核成功时保留编辑、已打开的助手和会话，不持久化草稿。登录改变或复核失败先隔离。
- [x] 依[Windows 指南](../../../react-frontend-template/scripts/windows/README.md)，在工程根将 `OPENAPI_SOURCE` 指向 J2 导出的 `../java-backend-template/app-server/target/openapi/system.json`，执行 `npm run api:check`、`./service.ps1 verify`、`npm run antd:lint`、`./service.ps1 build production`、`npm run test:e2e`。网页端不生成内部 API。
- [x] 拿到 Agent 依赖及初始化器产物后，标准与无聊天组合各执行 `./service.ps1 install`（按锁 npm ci），重复类型检查和生产构建，确认锁无漂移、首屏与总量预算通过。超限交回定位，不放宽预算。派生冲突、真实网关和服务联验由平台记录。

## R17 · 共享助手代码的渲染器预算

- [x] 用平台 h2 的 Vite 清单和 JS 字节数只读复算。旧规则将 265,713 B 的公式脚本计入基础，超过 1,300,000 B。以助手异步入口的静态依赖、全部普通来源和指定渲染器的依赖图判断，保留所有入口、共享脚本和首屏的原门禁。未按共享块名字放行。
- [x] `node --test tests/bundle-budget.test.mjs` 11/11。清单复算通过，未重新构建或改写 h2。拓扑、反例和原限额见[验证记录](../react-verification.md#r17-共享代码的归属)。

## 2026-12-27 · 实施交付

- [验证记录](../react-verification.md)列出先红后绿证据、测试环境与组合预算。R13 使用目录中的精确业务码，旧授权缺项时只读。R14 聚焦挂起期间遮挡页面及 body 弹层，同身份同授权才恢复编辑。退出开始或主动复核发 `invalidated`，登录和退出等原事件保留。
- `HomePage` 无台账权时不渲染页头，故按交接选择顶栏用户菜单左侧，不侵入业务示例。注册表保留 DEV 和生产数组，未选聊天不引入模块。装配需用两条独立页面权限守卫或按权加载的 `businessSlot`。
- Windows 公开导出对比、类型、lint、Vitest 155/155、Node 最终 60/60、普通浏览器 25+3、实际初始化器侧栏接线 3/3 通过。普通宿主与实装侧栏均按锁安装、构建通过。平台确认按 Vite 清单隔离专属异步渲染器的单块 750,000 B 和总量 3,700,000 B，基础脚本限额保持不变。
- 验收范围为 R2 宿主及侧栏隔离组合。完整派生及仅 API 派生、跨服务真实数据、生产代理与其他入口实装仍由平台或对应负责人复核。
