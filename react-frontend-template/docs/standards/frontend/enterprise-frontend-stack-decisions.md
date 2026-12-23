# 企业应用前端技术栈选型决策

面向登录后使用的管理后台、业务工作台和平台嵌入页，推荐采用 **React + TypeScript + Vite** 构建单页应用，以 **Ant Design** 实现业务界面，以 **TanStack Query** 管理服务端数据。Java 和 Python 两套 Web 模板采用相同的前端依赖，后端语言本身无需成为更换前端栈的理由。

新项目可以直接引用下一节作为开发基线，再在自己的设计文档中记录运行形态、认证、接口和部署决定。公开内容站点若要求服务端输出首屏 HTML 或依赖搜索引擎收录，应先确定渲染方案，再决定是否采用这里的静态单页架构。

## 可直接沿用的选型

| 要解决的问题 | 默认选择 | 选择依据与用法 |
| --- | --- | --- |
| 页面开发和构建 | React、React DOM、TypeScript 严格模式、Vite | 用组件组合业务界面，用类型检查约束页面和接口之间的数据传递。Vite 支持本地开发代理和生产静态构建，前端产物 `dist/` 可以独立交付。 |
| 多页面入口与导航 | React Router 的浏览器路由，按页面懒加载 | 列表、详情和编辑页可以通过 URL 直接打开，访问时再加载对应页面代码。将部署前缀交给路由的 `basename`，业务模块只维护逻辑路径。 |
| 表格、表单和业务样式 | Ant Design、Ant Design Icons、Day.js、普通 CSS | 复用 Table、Form、Drawer 等组件及其交互。日期输入和显示统一使用 Day.js。用 `ConfigProvider` 配置组件主题，业务 CSS 引用 `--app-*` 语义变量，使品牌色、间距等调整集中在主题层。 |
| 服务端数据与页面状态 | TanStack Query、React Hooks / Context、Ant Design Form | Query 管理查询缓存和写操作后的数据刷新。筛选条件、弹窗开关使用页面状态，字段值和校验交给 Form，认证和权限等跨页面能力通过 Provider 提供。这些需求已有明确归属，可省去额外的全局状态库。 |
| HTTP 请求与错误处理 | 基于原生 `fetch` 封装统一的 `apiClient` | 在一个入口处理 API 前缀、认证头、超时、请求 ID 和错误转换。模块只维护业务请求、响应解析与用户反馈，认证方式或代理地址变更时有明确的修改位置。 |
| 接口类型与运行时校验 | OpenAPI、`@hey-api/openapi-ts`、Zod | 后端提供 OpenAPI 时，通过 `api:sync` 生成 TypeScript 类型，使用 `api:check` 检查生成结果。编译器可发现调用方与声明不符；实际收到的 JSON、启动配置和宿主消息仍需在相应边界用 Zod 校验。 |
| 依赖管理与静态检查 | npm、`package-lock.json`、TypeScript、ESLint、Stylelint、Prettier | 提交锁文件，安装入口按锁文件还原依赖。分别检查类型、代码和 CSS，用 Prettier 统一格式。构建阶段检查入口、最大分块和 JavaScript 总体积，便于发现新增依赖对交付体积的影响。 |
| 行为测试与浏览器验收 | Vitest、Testing Library、jsdom、MSW、Playwright、axe | 组件测试用 MSW 模拟成功、失败和权限响应。用 Playwright 验证直接打开页面、刷新、键盘操作等真实浏览器行为；对关键页面做 axe 可访问性扫描和截图回归。 |

以用户管理页为例，列表的查询键包含分页和筛选条件，编辑表单由 Form 管理，保存操作经模块 API 调用统一客户端。保存成功后，让相关用户列表的查询缓存失效，页面即可重新获取数据。新项目可以复用这一流程，替换自己的字段和权限码。代码按业务放在 `src/modules/<feature>/`；应用壳负责装配路由和 Provider，有两个实际复用点时再把实现提取到 `src/shared/`。

## 每个应用需要单独决定的事项

| 决策项 | 确定方案时要回答的问题 | 模板中的选择及其影响 |
| --- | --- | --- |
| 独立系统或嵌入页 | 用户从哪里进入？谁提供导航、主题和用户上下文？ | Java 版的产品入口是独立管理后台，现有路由未开放嵌入页。Python 版同时提供 `/app` 和 `/embed`。采用 iframe 时需与宿主约定消息结构、允许的精确来源及上下文传递方式。 |
| 登录态和权限 | 谁签发凭据？刷新后由谁恢复会话？菜单可见性和按钮权限取自哪里？ | Java 版使用按应用 ID 和环境隔离的 `sessionStorage` 恢复同标签页登录态，并读取后端菜单和权限。Python 版把 Token 放在内存，独立登录取得用户信息，嵌入时可接收可信宿主下发的上下文。前端控制入口和按钮，后端对操作执行最终鉴权。 |
| 接口契约 | 从哪里取得 OpenAPI？成功、分页和错误如何表达？ | Java 版从 Springdoc 同步，区分 `data` 和分页的 `rows/total`；Python 版从 FastAPI 导出，用户列表采用 `items/page/page_size/total`。即使页面同名，删除用户的权限码也分别是 `system:user:remove` 和 `system:user:delete`。应按目标后端实现解析与授权。 |
| 配置交付 | 配置能否随应用重新构建？哪些值必须在部署现场提供？ | Java 版在构建时确定应用身份和环境配置，改值需要重新构建。Python 版在启动时读取并校验 `runtime-config.json`，便于单独交付运行参数，也要求静态服务能在正确路径返回该文件。浏览器可读取的配置只放公开值。 |
| 部署路径 | 应用位于域名根还是子路径？由谁配置静态服务器和 API 代理？ | 两套模板都用 `PUBLIC_PATH` 协调资源路径、路由前缀和默认 API 地址。例如部署在 `/tools/` 时，浏览器访问 `/tools/api/…`，代理转到后端 `/api/…`。直接刷新业务页面应返回 `index.html`，API 和静态配置请求则应各自返回对应内容。 |
| 品牌与界面密度 | 是否有宿主或产品品牌要求？用户主要在什么视口完成什么任务？ | Java 版默认采用芯境 V3.2，Python 版按项目需要选择视觉规范。可以共用组件库和语义变量机制，再决定品牌映射、表格密度和布局。相关依据见[样式工程标准](ai-ui-design-engineering-standard.md)。 |

## 版本基线与实现出处

以下为维护仓库提交 `17f95e2` 的依赖快照。两套前端的 8 个运行依赖和 19 个开发依赖版本一致。派生项目可从同一套依赖与锁文件起步，并在自己的仓库记录后续升级。具体构建体积预算和视觉回归基线也由各应用维护。

| 类别 | 模板锁定版本 |
| --- | --- |
| 框架与构建 | React / React DOM 19.2.5、TypeScript 6.0.3、Vite 8.2.1、React Router 7.18.2 |
| UI 与数据 | Ant Design 6.3.6、Ant Design Icons 6.1.1、Day.js 1.11.20、TanStack Query 5.99.2、Zod 4.3.6 |
| 接口与测试 | @hey-api/openapi-ts 0.97.3、Vitest 4.1.5、MSW 2.13.5、Playwright Test 1.59.1 |

两套模板均声明包管理器为 npm 11.9.0。完整版本见 [Java 版依赖清单](../../java-react-template/frontend/package.json)和 [Python 版依赖清单](../../python-react-template/frontend/package.json)。独立后台的菜单、认证和路径配置见 [Java 前端指南](../../java-react-template/frontend/docs/guide.md)；运行时配置和宿主嵌入协议见 [Python 前端指南](../../python-react-template/frontend/docs/guide.md)。
