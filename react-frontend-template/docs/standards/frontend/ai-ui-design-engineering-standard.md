# AI UI 设计与样式工程标准

本标准约束 AI 与工程团队如何基于「清透秩序蓝（Precision Hybrid）」设计系统完成页面设计与样式实现。具体视觉 Token、四类标准页面骨架与 Agentic 交互规范见 [`Agentic 应用 UI/UX 设计系统规范`](../ui/agentic-ui-design-system.md)，白盒组件分工与样式写法见 [`白盒组件体系与样式工程规范`](whitebox-component-standard.md)。

## 1. 核心工程原则

1. **先骨架后装饰**：优先套用标准数据管理页、业务+副驾工作台、对话+产物画布或零壳嵌入四类标准骨架，再收敛信息层级与操作路径。
2. **认知信任边界**：确定性源系统数据与 `✦ AI 推演` 内容必须清晰区分，统一使用 `--app-color-ai-*` 语义 Token 标识 AI 推演面与确认卡。
3. **白盒原语 + Ant Design 分工**：高频轻量原语与 Agentic 积木直接复用 `src/shared/ui/`（6 原语）与 `src/shared/blocks/`（6 积木）；`Modal`、`Drawer`、`Select`、`Dropdown`、复杂 `Table` 与 `Form` 复用由 `ThemeProvider` 主题化的 `antd@6.3.6`。
4. **双主题与双密度一等公民**：所有页面必须同时兼容亮/暗/跟随系统主题（`data-theme`）及标准 `36px` / 紧凑 `31px` 双密度（`data-density`），同排控件严格等高。
5. **全状态覆盖**：设计必须覆盖常规 6 态（加载、空数据、筛选无结果、失败可重试、无权限、正常）及 Agentic 6 态（流式生成、步骤执行、截断、待确认、回执、降级）。

## 2. 设计简报与轻量决策

常规页面直接套用四类标准骨架和白盒积木时，**无需填写长篇文档**；仅当涉及非标交互、复杂多栏协同或明显视觉改版时，在实现前使用极简半页 [`AI UI 设计简报`](../templates/frontend/ai-ui-design-brief.md) 确认目标任务、骨架选型、密度与关键状态。

## 3. Token 与样式实现约束

- 所有基础与业务样式消费 `src/styles/tokens.css` 中的 `--app-*` 语义变量。
- 业务模块确需私有扩展变量时，仅允许在 `<module>.tokens.css` 中定义 `--app-<module>-*` 变量，普通 `.css` 严禁出现 `#hex`、`rgb()`、`rgba()`、`hsl()` 字面量。
- 页面类名使用 `<module>-page` 与 BEM 风格（kebab-case）。
- **严禁** JSX 内联样式 `style={{ ... }}` 与 CSS `!important`。
- 图标统一按需具名导入 `lucide-react`（线条统一 `1.75`），顶层依赖不暴露 `@ant-design/icons`，源码守卫禁止直接导入。严禁外链 CDN、远程字体或公网样式。
- 不直接覆盖不稳定的 Ant Design 内部 DOM；优先通过组件属性、`ConfigProvider` 主题变量与外层容器控制布局。

## 4. 布局、视口与可访问性

默认验收视口覆盖：`1440 × 900`（桌面工作台）、`1366 × 768`（常见笔记本）、`960 × 620`（iframe）、`740 × 620`（紧凑 iframe）及契约要求时的 `390 × 844`（移动端）。

- 标准页使用 `layout: 'contained'`（最大宽 `1280px`），分屏工作台与画布使用 `layout: 'fluid'`（全宽）。
- 外层壳 `.shell-layout` / `.login-shell` 在任意目标视口均不得产生整体横向滚动（`scrollWidth <= clientWidth`）；宽表仅在 `.table-scroll` 内滚动。
- 满足 WCAG 2.2 AA 对比度与键盘可操作性：正确语义标签、清晰焦点环、弹层关闭焦点归还、异步状态使用 `role="status"` / `role="alert"` / `aria-busy`。
- 动效统一消费 `--app-motion-*` 并响应 `prefers-reduced-motion: reduce`。

## 5. 自动化守卫与视觉验收

交付前必须通过样式与工程门禁，并在开发态样板间 `/app/design-system` 核验亮/暗主题及标准/紧凑双密度的真实渲染效果：

```bash
npm run typecheck
npm run lint
npm run lint:styles
npm test
npm run build
```

视觉验收清单：

- 在 `/app/design-system` 对照标准骨架，分别检查明亮/深色主题与标准/紧凑密度下的文字对比度、微边框层级与同排控件等高对齐。
- 确认 `stylelint` 与 `tests/style-guardrails.test.mjs` 通过，无内联样式、无散落色值、无 `!important`。
- 关键路由执行 Playwright、axe 无障碍扫描与键盘导航验收；截图基线仅在人工确认后通过 `npm run test:e2e:update-snapshots` 更新。
