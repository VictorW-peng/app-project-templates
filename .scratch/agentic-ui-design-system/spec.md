Status: ready-for-agent

# 平台 Agentic 应用 UI/UX 设计系统与前端白盒组件重构规格

## 目标
面向平台未来的 Agentic Application，彻底移除过时的芯境门户 UI 规范（V3.2 / V2.1），建立以“清透秩序蓝（Precision Hybrid）+ 事实/AI 推演信任分层 + LUI/GUI 混合协同 + 务实减负白盒组件组装”为核心的全新前端开发规范与 UI/UX 设计规范，并在 `react-frontend-template` 中完成 Token、6+6 轻量白盒组件、基座正式页换装与内置可视化样板间（`/app/design-system`）实装验证。

## 约束与不做范围
- **反过度设计**：`src/shared/ui/` 仅封装 6 类高频轻量白盒原语取代 `global.css` 711 行裸样式；`Modal`、`Drawer`、`Select`、`Dropdown`、复杂 `Table` 与 `Form` 继续复用统一 Token 主题化的 `antd`。
- **不引入 OpenUI 依赖**：本次不安装 `@openuidev/*`，仅在白盒积木规范中保持自然的纯数据 TypeScript Props + 受控回调习惯与标准 `ArtifactPanel` 产物容器。
- **零回归守卫**：严格遵守 `style-guardrails`（禁内联 `style={{}}`、禁非 Token 文件散落色值、禁 `!important`、禁 `--xj-`）、`business-module-guardrails`（`src/modules/` 内禁直连存储与原生弹窗）、`build:budget` 及 WCAG 2.1/2.2 AA 无障碍与既有认证/权限行为契约。

## 任务拆分
- `01-standards-tokens-and-whitebox-ui.md`：重构 `docs/standards/` 规范套件、清透秩序蓝双模/双密度 Token、6+6 白盒组件库、外壳与基座页面换装及 `/app/design-system` 样板间。
- `02-tooling-guardrails-and-docs.md`：对齐 `generate-module.mjs`、`combinations/react-agent` 依赖声明、契约/守卫单测、状态记录及全套 `verify` / `build` / E2E 回归。
