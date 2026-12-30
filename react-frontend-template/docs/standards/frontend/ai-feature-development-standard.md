# AI 业务功能开发标准

本文规定代码 Agent 在本前端项目中新增或修改业务功能时的输入、实现和验收契约。目标是
让生成结果可以复核、可以测试、可以继续维护，而不是把参考样例或模型推测当成真实需求。

## 1. 适用范围

本标准适用于 `src/modules/` 下的页面、组件、表单、查询、上传、AI 协同工作台和相关测试。
它配合 [`Agentic 应用 UI/UX 设计系统规范`](../ui/agentic-ui-design-system.md)、
[`白盒组件体系与样式工程规范`](whitebox-component-standard.md)、
[`AI UI 设计与样式工程标准`](ai-ui-design-engineering-standard.md) 与仓库 `AGENTS.md` 执行。

开发态样板间（`/app/design-system`）与样例模块（`/app/reference-examples`）仅用于展示当前脚手架认可的视觉装配与工程模式，不得将其中的演示数据、接口地址或权限开关当作真实业务值复制。

## 2. 开发输入契约

开始编码前，任务说明至少明确以下内容：

- 业务目标与明确不做的范围。
- 页面入口、路由、`layout`（`contained` 或 `fluid`）、目标视口及是否需要 iframe 接入。
- 所选标准页面骨架与默认密度（`comfortable` / `compact`）；仅非标复杂页面补填极简设计简报。
- 数据来源、请求字段、响应字段、分页方式和错误语义。
- 用户角色、可见范围、可执行操作和危险操作确认方式（含 AI 写操作的内联确认卡规则）。
- 加载、空数据、失败、无权限、只读和成功反馈状态（Agentic 页面补齐流式、步骤、截断与确认回执态）。
- 可观察的验收条件以及需要保留的既有行为。

缺少会改变业务结果的信息时，Agent 必须把未知项列为待确认项，不得虚构字段、状态流转、权限规则或接口成功条件。

## 3. 组件与样例选择规则

1. **视觉与交互拼装**：优先在开发态打开 `/app/design-system` 查阅真实组件效果，直接从 `src/shared/ui/` 与 `src/shared/blocks/` 拼装，复杂表格/弹层/选择器复用 `antd@6.3.6`，图标默认使用 `lucide-react`。
2. **业务流程与数据流**：阅读 `src/modules/reference-examples/README.md`，选择覆盖完整流程的样例（CRUD、复杂表单、上传、并发冲突、长任务等），再替换为真实业务契约。
3. **Ant Design CLI**：离线查询固定版本 `antd@6.3.6` API，不引入 Ant Design Pro、第二套路由、第二套状态库或额外 CSS 框架。

## 4. 模块结构与实现顺序

一个有接口交互的业务模块按实际职责组织，不预建空目录：

```text
src/modules/<feature>/
  api/          接口适配和 Zod 边界校验
  components/   模块内专属视图（必要时从 shared 白盒复制改写）
  hooks/        TanStack Query 查询、变更和状态组合
  model/        类型、schema 和纯业务规则
  manifest.ts   模块路由、权限与 layout 声明
  <Feature>Page.tsx
```

实现顺序：明确验收条件 → 补失败测试 → 定义 model 与 API 契约 → 实现 Query Hook → 使用白盒组件与 `antd` 完成页面交互 → 补齐端到端主流程。

新模块可填写 `scripts/module-contract.example.json` 对应契约后运行：

```bash
npm run generate:module -- --contract ./path/to/module-contract.json
```

交付前必须实现真实行为、删除 `SCAFFOLD_TODO` 并在 `src/app/modules/registry.ts` 登记。

## 5. API、数据与安全契约

- 页面和业务组件不得直接使用 `fetch` 或 `axios`；通过 runtime hook 获取 `apiClient`，在模块 `api/` 内完成适配。
- 编码前运行 `npm run api:check`；后端契约变化时运行 `npm run api:sync`，从 `src/generated/api/` 导入真实类型，不手改生成物。
- 所有不可信响应在 API 边界使用 Zod 校验，组件只接收已验证的业务类型。
- 业务模块（`src/modules/`）不得直接访问 `localStorage`、`sessionStorage` 或 `document.cookie`；主题与密度偏好统一通过 `src/shared/theme/` 提供的 Hook 读取。
- 日志、步骤条和用户提示不得泄露 token、内部地址、SQL、堆栈或原始异常；错误通过 `ApiError` 按稳定 `code` 映射为中文文案。
- 写操作成功后仅失效必要的查询键；失败时保留用户输入并支持安全重试。

## 6. UI 与交互契约

- 每个数据页面都覆盖加载、空数据、失败、无权限与正常状态（推荐使用 `StateView` 统一表达）。
- 表单具备字段级校验、提交中防重、未保存修改离开确认；不可逆操作使用 Ant Design `Modal` 或 `InlineConfirmCard` 二次确认，禁止原生 `window.confirm` / `prompt`。
- 权限同时约束入口、按钮态与后端鉴权，使用 `resource:action` 命名与 `PermissionRuntime`。
- 页面样式严格遵守 `--app-*` Token、无内联样式、无 `!important`、无私有色值，兼容明亮/深色双主题与标准/紧凑双密度。

## 7. 测试与验证契约

测试重点覆盖业务契约而非浅层渲染：

- model 与 API：schema 成功/失败、参数编码、响应归一化。
- 页面交互：查询、新建/编辑、脏数据保护、危险操作确认、权限与错误反馈。
- 守卫与静态检查：样式守卫、业务模块守卫、模块注册表 1:1 校验与生产构建体积预算（`build:budget`）。

交付前至少运行：

```bash
npm run api:check
npm run typecheck
npm run lint
npm run lint:styles
npm test
npm run build
```

入口、路由、runtime、iframe 或代理变化时追加 `npm run test:e2e`。

## 8. 验收清单

- [ ] 未知业务项已确认或显式标注，未把样例/样板间数据当作真实业务契约。
- [ ] 模块边界清晰，无直接 `fetch`、浏览器存储或原生弹窗。
- [ ] API 响应经 Zod 校验，错误反馈清晰且不泄露内部信息。
- [ ] 覆盖常规与 Agentic 必要状态、双主题/双密度及目标视口，无横向滚动。
- [ ] 样式仅消费 `--app-*` Token，无内联样式与 `!important`。
- [ ] 类型、Lint、样式检查、单测与生产构建预算全部通过。
