# AI UI 设计简报（极简决策卡）

> **免填说明**：若页面直接套用 [`Agentic 应用 UI/UX 设计系统规范`](../../ui/agentic-ui-design-system.md) 中的 4 类标准骨架与 `src/shared/ui/` + `src/shared/blocks/` 白盒积木，**无需填写长篇简报**，直接在任务说明中注明所选骨架和路由 `layout` 即可。仅在非标复杂交互或明显改版时填写以下半页决策卡。

## 1. 任务与骨架

- **目标用户与核心任务**：
- **标准骨架选型**：`标准数据管理页 (contained)` / `业务+副驾工作台 (fluid)` / `对话+产物画布 (fluid)` / `零壳嵌入 (embed)` / `非标（说明原因）`
- **默认密度与目标视口**：`comfortable (36px)` / `compact (31px)`；视口 `1440×900` / `960×620 iframe` / `390×844`

## 2. 信息优先级与操作分层

1. 首屏主信息 / 主操作（单视口仅 1 个主按钮）：
2. 次要操作与筛选栏控件（同排等高）：
3. 危险操作与 AI 写操作确认方式（`Modal` / `InlineConfirmCard`）：

## 3. 组件分工与 AI 认知边界

- **白盒组件复用**：`src/shared/ui/`（如 `StatCard`、`Badge`）+ `src/shared/blocks/`（如 `SplitWorkspace`、`ArtifactPanel`）
- **Ant Design 重控件**：`Table` / `Select` / `Drawer` / `Modal` / `Form`
- **是否含 AI 推演面**：否 / 是（注明哪些区域标示 `✦ AI 推演`、哪些对象作为 `ContextChip` 绑定）
- **是否需复制白盒源码定制**：否 / 是（说明 `src/modules/<feature>/components/` 定制点）

## 4. 状态与验收底线

- [ ] 常规 6 态（加载 / 空数据 / 筛选无结果 / 失败重试 / 无权限 / 正常）
- [ ] Agentic 态（流式生成 / 步骤展开 / 截断提示 / 内联确认与回执 / 降级提示，按需勾选）
- [ ] 亮/暗双主题 + 标准/紧凑双密度 + 窄视口零横向滚动 + WCAG 2.2 AA
- [ ] 通过 `npm run lint:styles`、`npm test`、`npm run build`（含 `build:budget`）与 `/app/design-system` 视觉验收对照
