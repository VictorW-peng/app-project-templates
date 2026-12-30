# Agentic 应用 UI/UX 设计系统规范（清透秩序蓝 · Precision Hybrid）

本规范是平台 React 前端基座与 Agentic 业务应用的默认视觉与交互设计系统，配合同目录单文件离线交互式视觉手册 [`agentic-ui-design-system.html`](agentic-ui-design-system.html)（无需安装 Node/依赖，双击即可在内网浏览器实操检视双主题、双密度与交互沙盒）、[`白盒组件开发规范`](../frontend/whitebox-component-standard.md) 与开发态交互样板间（`/app/design-system`）落地使用。

---

## 1. 设计定位与三项核心原则

1. **清透秩序降噪（Precision）**：以冷静的岩灰表面层次和 `1px` 微边框取代重阴影与大面积装饰渐变；收紧字阶和圆角，让数据、状态与动作成为第一视觉重心。
2. **认知信任边界（Deterministic vs `✦ AI 推演`）**：严格区分「确定性源系统事实数据」与「AI 推理/生成洞察」。所有 AI 辅助区、预测值、摘要卡片或产物舞台必须以 `✦ AI 推演` 语义标识（`--app-color-ai-*`）明确边界，不允许把推测结论伪装成源系统原始记录。
3. **RICH 混合界面双向协同（LUI + GUI）**：自然语言（LUI）与结构化业务控件（GUI）同屏互补而非割裂跳转。选中表格行、工单或对象时，以显式对象胶囊注入副驾上下文；副驾产出的结构化方案、表格或待审写操作直接在右侧舞台或内联确认卡中闭环。

---

## 2. 语义 Token 速查表

所有页面和组件仅允许消费 `src/styles/tokens.css` 中的 `--app-*` 语义变量，严禁在普通 CSS 中写硬编码色值或内联样式。

### 2.1 清透秩序蓝亮 / 暗色阶

| 语义角色 | CSS 变量 | 亮色（`:root` 默认） | 暗色（`data-theme="dark"` / `auto`） |
| --- | --- | --- | --- |
| 品牌主色 / 悬停 / 激活 | `--app-color-brand` / `-hover` / `-active` | `#2563eb` / `#1d4ed8` / `#1e40af` | `#3b82f6` / `#60a5fa` / `#2563eb`（自定义暗色主色自动校检并提亮至 WCAG AA ≥ 4.5:1） |
| 品牌浅底 | `--app-color-brand-subtle` | `#eff6ff` | `rgb(59 130 246 / 14%)` |
| 页面画布 / 卡片表面 | `--app-color-bg-page` / `--app-color-bg-container` | `#f6f8fb` / `#fff` | `#0b101b` / `#121927` |
| 次级底 / 静音底 | `--app-color-bg-subtle` / `--app-color-bg-muted` | `#f8fafc` / `#f1f5f9` | `#161f30` / `#1c273b` |
| `1px` 微边框 / 悬停边框 | `--app-color-border` / `--app-color-border-hover` | `#e2e8f0` / `#cbd5e1` | `rgb(148 163 184 / 16%)` / `rgb(148 163 184 / 28%)` |
| 标题 / 正文 / 次级文字 | `--app-color-text-heading` / `-text` / `-secondary` | `#0f172a` / `#1e293b` / `#526074` | `#f8fafc` / `#e2e8f0` / `#94a3b8` |
| 状态色（成功 / 告警 / 危险） | `--app-color-success` / `-warning` / `-danger` | `#059669` / `#d97706` / `#dc2626` | `#10b981` / `#f59e0b` / `#ef4444` |

### 2.2 AI 认知信任微光 Token

| 语义角色 | CSS 变量 | 用途约束 |
| --- | --- | --- |
| AI 强调色 | `--app-color-ai-accent` | `✦` 星标、AI 徽章文字、AI 按钮与副驾输入焦点 |
| AI 浅色表面 | `--app-color-ai-surface` | AI 洞察卡片底色、副驾对象胶囊底色、推演区块背景 |
| AI 边框 | `--app-color-ai-border` | 区分 AI 推演面板与普通数据卡片的 `1px` 边界 |
| AI 柔和辉光 | `--app-shadow-ai-glow` | 仅用于 AI 确认卡、推演舞台或激活态输入舱，禁大面积泛光 |

### 2.3 字阶、等宽数值与双密度等高几何

- **字阶收敛**：页面标题 `20–22px`（`--app-font-size-page-title: 22px`）、区块标题 `16px`（`--app-font-size-section-title`）、卡片标题 `15px`（`--app-font-size-card-title`）、正文 `14px`（`--app-font-size-body`）、表头与辅助说明 `12–13px`（`--app-font-size-xs` / `--app-font-size-sm`）。
- **数值与编号对齐**：指标卡片数值、表格金额/数量/百分比、编号与时间统一开启 `font-variant-numeric: tabular-nums`；编号、代码、权限码和接口标识使用 `--app-font-family-mono`。
- **双密度等高规则**：同一排的 `Input`、`SearchInput`、`Select`、`Segmented` 与 `Button` 必须**严格等高**：
  - 标准密度（默认 `comfortable`）：`--app-control-height: 36px`（小号 `30px`，大号 `40px`），卡片内边距 `20px`，表格单元格 `12px 16px`。
  - 紧凑密度（`:root[data-density='compact']`）：`--app-control-height: 31px`（小号 `26px`，大号 `36px`），卡片内边距 `14px`，表格单元格 `8px 12px`；`ThemeProvider` 显式向 `antd` 传入对应控件尺寸与单元格内边距 Token（不叠加会二次扣减 4px 高度的 `compactAlgorithm`），确保白盒原语与 `antd` `Select` / `Input` / `Button` 高度误差为 `0px`。
- **圆角、层级与动效**：圆角收敛为 `6px`（`--app-radius-sm`）/ `8px`（`--app-radius-container` & `--app-radius-control`）/ `12px`（`--app-radius-card`）/ `16px`（`--app-radius-modal`）；阴影仅分轻卡片 `--app-shadow-container` 与浮层 `--app-shadow-overlay`；动效 `140ms / 200ms / 280ms` 且自动响应 `prefers-reduced-motion: reduce`。

---

## 3. 四类标准页面空间骨架

模块路由通过 `ModuleRoute.layout`（`'contained' | 'fluid'`）与 `shell` 声明骨架，常规业务直接复用，避免自造页面壳：

| # | 页面骨架 | 路由配置 | 空间结构与适用场景 |
| --- | --- | --- | --- |
| 1 | **标准数据与管理页** | `layout: 'contained'`（默认，居中最大宽 `1280px`） | `PageHeader` → 可选 `StatCard` 摘要行 → `FilterBar` → 数据表 / 卡片列表；适用于台账、配置、成员与角色管理。 |
| 2 | **业务 + 副驾协同工作台** | `layout: 'fluid'`（全宽） | `SplitWorkspace` 左侧结构化列表/表单 + 右侧可折叠副驾（`ComposerBox` + `StepTrace` + `InlineConfirmCard`），点击业务行实时同步对象胶囊。 |
| 3 | **对话 + 产物分屏画布** | `layout: 'fluid'`（全宽）或 `shell: false` | 左侧对话流与意图追问 + 右侧 `ArtifactPanel` 产物舞台（含源数据 / `✦ AI 推演` 标识、版本切换与局部错误边界）。 |
| 4 | **零壳嵌入视图** | `/embed`（`EmbedShell`） | 自动剥离独立顶栏与导航，仅保留核心内容与高度同步，避免与宿主门户出现双导航。 |

---

## 4. Agentic 核心交互契约

- **显式对象胶囊（`ContextChip`）**：在 `ComposerBox` 底部清晰展示当前注入给 Agent 的业务对象（如 `批次 LOT-2026-0418`），支持一键移除，避免隐式上下文漂移。
- **渐进式折叠步骤条（`StepTrace`）**：默认折叠工具调用细节，展示耗时与进度摘要；展开后以五态结果表达每步可见性：
  - `running`（执行中）、`available`（已获取可读结果）、`truncated`（结果过长已截断）、`hidden`（受权限或脱敏策略隐藏明细）、`error`（调用失败含可行动提示）。
- **非阻塞内联写操作确认卡（`InlineConfirmCard`）**：Agent 建议执行写库、审批、下发等变更时，在对话流或副驾内联渲染确认卡，列明动作名、目标对象、参数摘要、影响说明与倒计时；批准/拒绝后原地收敛为只读回执态，不锁死整页。
- **12 态反馈矩阵**：常规数据与管理页面必须覆盖基础 6 态（加载中、空数据、筛选无结果、请求失败可重试、无权限、正常态）；**具备对应 AI 能力的视图**额外补齐 Agentic 扩展 6 态：流式生成中（可停止）、工具步骤执行中、结果截断提示、待人工确认、已批准/已拒绝回执、模型未配置或服务暂不可用降级态。

---

## 5. 上线必检 8 条底线

1. **内网离线零外联**：零公网字体、零远程图标 CDN、零外链样式或脚本。
2. **零横向滚动与窄屏基线**：在 `1440×900`、`1366×768`、`960×620`（iframe）与 `390×844` 窄屏（单列堆叠、工具栏自动换行、外层无溢出）下，外层壳 `.shell-layout` / `.login-shell` 始终满足 `scrollWidth <= clientWidth`（宽表仅在自身 `.table-scroll` 内滚动）。
3. **无障碍 WCAG 2.2 AA**：正文与关键状态对比度达标，键盘 `Tab` 顺序自然，弹窗/抽屉/菜单关闭后焦点准确归还触发器，颜色不作为唯一语义载体。
4. **安全与脱敏边界**：前端文案、错误态、步骤条与日志绝不泄露 Token、Cookie、SQL、堆栈或内部工程 ID。
5. **纯语义 Token 工程化**：零 JSX 内联 `style={{}}`、零非 Token CSS 硬编码色值、零 `!important`，通过 `npm run lint:styles` 与 `tests/style-guardrails.test.mjs`。
6. **同排等高与数值对齐**：筛选栏控件在标准（`36px`）与紧凑（`31px`）密度下严格等高，关键指标和编号启用 `tabular-nums`。
7. **写操作二次确认与脏数据保护**：不可逆操作与 AI 写动作必须确认；未保存表单离开前阻断提示。
8. **生产包体积与开发态隔离**：样板间（`/app/design-system`）与示例模块声明 `devOnly: true`，`npm run build`（含 `build:budget`）通过且不引入开发态代码。
