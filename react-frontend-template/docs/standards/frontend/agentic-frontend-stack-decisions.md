# Agentic 应用前端技术栈与架构选型决策

面向 AgentOS 平台的 **Agentic 业务应用**（人机协同工作台、流式推演与产物画布、高密度确定性数据视图及受控门户嵌入），前端基座统一采用 **React 19 + TypeScript + Vite 8** 单页架构，以 **6+6 源码白盒组件 + 主题化 Ant Design 6 重控件 + Lucide Icons** 分层构建界面，以 **TanStack Query 5 + OpenAPI + Zod 4** 管理数据流与契约边界。

无论应用后端挂载 Java（Spring Boot）、Python（FastAPI），还是采用轻量 Agent 单服务模式，前端均共用同一套「清透秩序蓝（Precision Hybrid）」设计系统、双主题/双密度运行时引擎与锁文件基线，不因后端技术栈差异拆分前端栈或视觉规范。

## 1. 核心技术栈与分层职责

| 架构层级 | 唯一默认选型 | 职责边界与工程依据 |
| --- | --- | --- |
| **应用构建与模块路由** | React 19.2、TypeScript 6（严格模式）、Vite 8.2、React Router 7.18 | 业务能力一律按 `src/modules/<id>/manifest.ts` 插件化注册，声明 `layout: 'contained' \| 'fluid'` 与权限码；`devOnly` 模块在生产构建中自动摇树剔除。 |
| **设计系统与主题密度引擎** | `src/styles/tokens.css`（`--app-*`）+ `ThemeProvider` | 单一语义源同步驱动原生 CSS 变量与 Ant Design `ConfigProvider`；支持明亮/深色/跟随系统（含深色自定义主色 WCAG 2.2 AA 自动对比度提亮）、标准 `36px` / 紧凑 `31px` 同排零误差等高双密度，以及 `iframe` 宿主主题实时同步与存储隔离。 |
| **轻量原语与 Agentic 协同积木** | `src/shared/ui/`（6 原语）+ `src/shared/blocks/`（6 积木）+ `clsx` | 零黑盒源码白盒组件，仅接收纯数据 Props 与受控回调；统一承载确定性业务数据与 `✦ AI 推演` 认知信任边界、工具步骤折叠（`StepTrace`）、高风险写操作内联确认（`InlineConfirmCard`）与分栏工作台/产物舞台（`SplitWorkspace` / `ArtifactPanel`）。 |
| **复杂弹层与重交互控件** | Ant Design 6.3.6、Day.js | 仅在复杂交互场景复用 `Modal`、`Drawer`、`Select`、`Dropdown`、复杂 `Table`、`Form`、`DatePicker`、`Upload`，依托其成熟的焦点管理与键盘无障碍能力，不重复造复杂控件轮子。 |
| **图标体系** | `lucide-react`（`1.75px` 线性描边） | 全仓业务模块与白盒组件唯一标准图标库，按需具名导入；顶层依赖不暴露 `@ant-design/icons`，源码门禁直接拦截非标图标导入。 |
| **服务端状态与接口契约** | TanStack Query 5.99、统一 `apiClient`、`@hey-api/openapi-ts`、Zod 4.3 | 同源请求、超时与错误归一化收口于 `apiClient`；接口类型由 `npm run api:sync` 从后端快照生成，运行时边界使用 Zod 校验，不引入额外全局状态库。 |
| **生成式视图（Generative UI）演进边界** | 纯数据白盒 Props + `ArtifactPanel` 局部 `ErrorBoundary` | 现阶段不预绑 `@openuidev/*` 等动态 DSL 运行时依赖；通过白盒积木的纯视图层契约与错误边界隔离，为后续按需挂载只读结构化生成视图预留零重构接入槽位。 |
| **自动化门禁与浏览器验收** | ESLint、Stylelint、4 套 Node 契约守卫、Vitest + MSW、Playwright + `axe`、`build:budget` | 静态拦截内联样式、私有硬编码色值、模块越界导入、非标图标库、冲突 UI 框架与超限包体积；浏览器实测双主题/双密度 WCAG AA 对比度、同排等高与键盘归焦。 |

## 2. 每个派生应用需明确的四项架构决策

| 决策维度 | 立项或生成模块时需回答的问题 | 基座支撑机制与规范入口 |
| --- | --- | --- |
| **1. 主交互原型与页面骨架** | 核心场景属于高密度数据台账、业务+副驾分栏工作台、对话+产物画布，还是门户受控嵌入？ | 按 [`agentic-ui-design-system.md`](../ui/agentic-ui-design-system.md) 四类骨架选择，并用 `npm run generate:module` 生成 `data-workbench`、`copilot-workbench` 或 `artifact-canvas` 白盒骨架。 |
| **2. Agent 协同挂载形态** | 是否需要挂载原生 Agent 会话模块？采用侧栏/内嵌面板/悬浮球，还是独立 `/chat` 主视图？ | 按 [宿主契约](../../host-contract.md) 与初始化器选择 `drawer`、`panel`、`widget`、`page` 或 `api`；未挂载对话 UI 的项目保持精简宿主锁文件，零冗余聊天渲染器体积。 |
| **3. 身份会话与门户接入模式** | 独立网页本地账号登录、可信网关/芯境服务端验票，还是作为第三方门户 `iframe` 子视图？ | 统一遵循 `standards/auth-contract.md` 的 `/api/auth/*` 同源 HttpOnly 会话与 `/api/auth/me` 复核；`embedMode=iframe` 下校验精确 `postMessageOriginAllowlist` 与 Zod 消息契约。 |
| **4. 部署前缀与现场运行参数** | 部署在域名根路径 `/` 还是子路径（如 `/orders/`）？哪些公开参数由运维现场注入？ | 构建时通过 `PUBLIC_PATH` 统一协调资源根、路由 `basename` 与 `/api` 代理前缀；公开运行配置通过 `dist/runtime-config.json` 现场只读挂载。 |

## 3. 版本与预算基线

- **依赖锁权威源**：标准宿主以 `react-frontend-template/{package.json,package-lock.json}` 为准；挂载 Agent 聊天 UI 的项目使用 `combinations/react-agent/{package.json,package-lock.json}` 配对锁文件。
- **生产包体积红线（未压缩 JS）**：入口 chunk `≤ 250,000 B`、基础最大单块 `≤ 550,000 B`、基础静态可达总量 `≤ 1,300,000 B`（聊天异步 Mermaid / KaTeX 渲染器独立预算核算），任何 `devOnly` 模块（如 `/app/design-system`、`/app/reference-examples`）严禁混入生产包。

相关规范见 [Agentic 应用 UI/UX 设计系统规范](../ui/agentic-ui-design-system.md)、[离线交互视觉手册](../ui/agentic-ui-design-system.html)、[白盒组件体系与样式工程规范](whitebox-component-standard.md)、[应用认证契约](../../../../standards/auth-contract.md) 与 [模块契约](../../module-contract.md)。
