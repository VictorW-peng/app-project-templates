# XJ-R · 首跳结果隔离与成员页授权

只负责 `react-frontend-template/`。沿用[前端规则](../../../react-frontend-template/AGENTS.md)、[简报](../ui-brief.md)及[原型](../prototype.html)，以[共同设计](../design.md)的失败隔离和脱敏边界为准。先按约定用 MSW、模拟导航和现有 Playwright 夹具，不等真实后端。

## 文件与顺序

1. `src/main.tsx`、`bootstrap/create-app-runtime.ts` 在常规 `session.recheck()` 前识别精确结果地址。`base/auth/login-page/LoginPage.tsx` 的结果卡不走 `AuthGuard` 自动导航，隔离 `browser-session.ts` 的聚焦、恢复和跨标签监听。成功页清除标记、复核 `me`，沿用身份失效、清缓存、模块重置和跨标签通知。退出回登录卡，提示只退出本应用。未接保持原单卡。
2. `runtime-config/`、`public/runtime-config.json`、`src/shared/config/runtime-config-schema.ts` 同步两个公开展示字段。`vite.config.ts`、`deploy/nginx/{site.conf.template,start.sh}` 在根及子路径把首跳直送会话方，覆盖代理错误日志、来源头、请求行上限与不缓存。脚本不读票据或 Cookie，不拼接入口链接。
3. `src/modules/members/{MembersPage,MemberForm}.tsx`、`api/`、`model/`、`hooks/` 增加来源列、待授权、开通、关联和预关联。按页批量补来源，沿用角色选项及目标保护。候选显示账号、状态、角色，禁止默认选中，始终要求人工核对并输入完整主体，待授权提交 expected_sub，预关联支持 sub 与 member_id 组合，不以姓名或摘要匹配。冲突刷新列表。用 `scripts/sync-openapi.mjs` 单独同步 Java 选配管理类型，沿用 `apiClient`，不覆盖基础快照。更新 `docs/host-contract.md`、`docs/STATUS.md`。

## 验收

- [x] `tests/unit/app-runtime.test.ts`、`tests/integration/browser-session.test.ts` 覆盖[规格 X3、X4](../spec.md)。甲已登录，乙失败或待授权时，刷新、聚焦、后退及跨标签通知均无 `me`、业务或助手请求，不登出甲。成功换人后旧响应、草稿和确认不再出现。
- [x] `tests/e2e/` 和 `tests/contract/proxy-declarations.test.mjs` 覆盖 X1–X6，含两种基址、六种原型结果、同名取消、重复确认、管理返回和未接模式无新增请求。无演示面板、票据输入或额外导航。日志和截图不留原参数。
- [ ] 按 [Windows 指南](../../../react-frontend-template/scripts/windows/README.md)执行 `npm run api:check`、`.\service.ps1 verify`、`npm run antd:lint`、`.\service.ps1 build production`、`npm run test:e2e`。类型比对依赖选配导出，初始化器和轻量代理交平台联验。

## J03 · 选配类型复核

2026-12-27 对照 03:24:04 的 Java xinjing.json 单独重新生成。两份 api:check 与工程类型检查通过，核对空页、来源页、待授权页，以及 4 种完整开通或关联输入。基础快照、基础类型、测试时限和门禁未改。[定向记录](../react-verification.md#j03-选配类型复核)。

## 首评增量

- [x] R01 在开通或关联成功、409 冲突后重置成员和待授权查询，撤销首次加载中的旧请求并取回新列表。受控响应分别延迟第一次成员 GET 和第一次待授权 GET，均不需要手动刷新。
- [x] R02 开通、关联、预关联复用未保存确认，覆盖 Escape、关闭、取消和浏览器后退。继续编辑保留输入，放弃不提交。身份变化或冲突直接销毁草稿，未增加持久化。
- [x] 预关联 sub 明示并校验首尾空白和 UTF-8 1024 字节限制，原值不自动修剪。待授权 expected_sub 原样核对，409 撤下草稿。
- 复现、改动原因和本轮验证范围见[增量记录](../react-verification.md#r01-和-r02-首评修复)。本轮只做定向验证，完整套件由平台安排。

## 实施交回

已接通固定结果隔离、成功复核、显式本地登录、成员来源、待授权核实与预关联。使用实际 Java system、xinjing 两份独立导出，选配只生成管理 GET、POST。裸跑 Python 派生仅选 application 范围。前端用模拟 API 和回环代理验证，未连真实服务。

[验证记录](../react-verification.md)含红绿对照、双基址浏览器检查、生产预算与平台追加的旧示例排查。工程门禁保留未勾选，首评修复前 Windows verify 的 Vitest 158/161，旧示例有 3 项超时。未修改超时、并发或示例业务逻辑。真实签发、撤销与派生组合由平台联验。
