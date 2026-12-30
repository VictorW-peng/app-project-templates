# 白盒组件体系与样式工程规范

本规范定义基座自建白盒组件与 Ant Design 重控件的分工边界，旨在用最小组件表面积消除 `global.css` 样式膨胀，降低业务开发与 AI 编码心智负担。

---

## 1. 6 + 6 白盒组件与 Ant Design 分工边界

基座不重复造复杂交互轮子。基础高频轻量原语和 Agentic 协同积木采用**源码级白盒组件**（代码精炼、零黑盒样式覆盖）；复杂弹层与表单重控件继续直接使用由 `ThemeProvider` 统一主题化的 `antd@6.3.6`。

| 层级 | 路径 / 来源 | 成员清单 | 职责与选型边界 |
| --- | --- | --- | --- |
| **6 类轻量原语** | `src/shared/ui/` | `Button`（含 `buttonClassName`）、`Input / SearchInput`、`Badge`、`Card / StatCard`、`Segmented`、`StateView` | 取代全局散落裸类；统一等高几何、双主题/双密度适配与 `✦ AI 推演` 视觉语义。 |
| **6 类布局与 Agentic 积木** | `src/shared/blocks/` | `PageHeader / FilterBar`、`SplitWorkspace`、`ComposerBox`、`StepTrace`、`InlineConfirmCard`、`ArtifactPanel` | 统一四类页面骨架、对象胶囊联动、工具步骤折叠、内联写操作确认与产物舞台容器。 |
| **重交互控件** | `antd@6.3.6` | `Modal`、`Drawer`、`Select`、`Dropdown`、复杂 `Table`、`Form`、`DatePicker`、`Tooltip` | 依托 `ConfigProvider` 同步主色、圆角、暗色算法与紧凑密度算法；业务不重写其底层弹层/焦点管理逻辑。 |
| **图标体系** | `lucide-react` | 按需具名导入（如 `RefreshCw`、`Sparkles`、`Plus`） | 全仓新页面、业务模块与白盒组件统一使用 `lucide-react`（线条统一 `1.75`）；顶层依赖不暴露 `@ant-design/icons`，源码守卫禁止直接导入。 |

---

## 2. 纯 CSS 变量样式规则

所有白盒组件与业务模块样式受 `stylelint` 和 `tests/style-guardrails.test.mjs` 强制守卫：

1. **禁止内联样式**：JSX 中严禁出现 `style={{ ... }}`。动态视觉状态使用语义类名（如 `ui-badge--ai`）、HTML 原生元素（如 `<progress>`）或 SVG 几何属性表达。
2. **禁止私有色值**：除 `src/styles/tokens.css`（及明确声明的 `*.tokens.css`）外，任何 `.css` 文件严禁出现 `#hex`、`rgb()`、`rgba()`、`hsl()`、`hsla()` 字面量，必须全部通过 `var(--app-*)` 消费。
3. **禁止 `!important`**：通过清晰的类名作用域与导入顺序维护层叠关系。
4. **类名与变量命名**：CSS 变量统一 `--app-*` 命名空间；类名采用 kebab-case 或 BEM（如 `ui-btn`、`ui-btn--primary`、`blk-artifact__header`）。
5. **同排等高约定**：凡可能并排摆放于 `FilterBar` 或表单行的按钮、输入框、搜索框，高度统一绑定 `var(--app-control-height)`（`sm` 档绑定 `var(--app-control-height-sm)`），确保切换 `comfortable` / `compact` 密度时自动齐平。

---

## 3. 纯数据 Props 与受控回调约定

`src/shared/ui/` 与 `src/shared/blocks/` 的组件必须保持**纯视图层纯净性**：

- **仅接收纯数据 TypeScript Props 与受控事件回调**（例如 `steps: StepTraceItem[]`、`onApprove?: () => void`、`artifacts` 数据对象等），不在白盒组件内直接调用 `apiClient`、`fetch`、TanStack Query 或读写浏览器存储。
- **不反向依赖业务模块**：`src/base` 与 `src/shared` 永不导入 `src/modules`；`src/app` 仅通过唯一注册表 `src/app/modules/registry.ts` 导入各模块 `manifest.ts`。
- **为动态视图与产物渲染预留自然边界**：`ArtifactPanel` 内置局部 `ErrorBoundary`，业务页或未来动态产物只需向其传入声明式数据与渲染子项即可安全隔离异常。

---

## 4. 复用 vs 复制源码（White-box Escape Hatch）

白盒体系的核心价值是「默认即用、需要时可随时接管源码」：

- **直接 `import` 拼装（90% 场景）**：从 `../../shared/ui` 与 `../../shared/blocks` 导入组合标准数据页、管理页、副驾工作台或对话产物画布；通过标准 Props（`variant`、`tone`、`surface`、`density`）即可覆盖绝大多数需求。
- **复制到模块内定制（10% 非标场景）**：当某个业务模块需要显著偏离平台规范的专属结构（如复杂工艺流程图、多维排程画布、特殊审批卡片）时，**不要向 `src/shared/` 不断堆叠一次性 Props**，而应直接将最接近的白盒组件文件复制到 `src/modules/<feature>/components/` 下自由改写，仅保留 `--app-*` Token 消费与可访问性底线。
- **回流原则**：只有当同一改进在**两个及以上真实业务模块**中稳定复用时，再提炼回 `src/shared/`。
