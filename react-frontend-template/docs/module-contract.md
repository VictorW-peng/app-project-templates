# 模块契约（module contract）

前端基座按「可插拔模块」组织业务能力。每个 `src/modules/<id>/` 目录代表一个独立能力单元（如业务功能、Agent 对话、嵌入页或开发样例）：基座负责统一装配，模块只关注自身业务内容。

## 四条核心规则

| 规则 | 含义 | 守护机制 |
| --- | --- | --- |
| 注册模块 | 将页面和清单放入模块目录，在注册表登记。新增代理前缀另按开发代理要求接入 | `src/app/modules/registry.ts` |
| 零残留移除 | 删除目录并移除注册行后，对应路由、导航与守卫自动消失 | 注册表作为唯一事实源 |
| 单向依赖 | `src/base` 与 `src/shared` 永不导入 `src/modules`；`src/app` 仅通过唯一注册表导入各模块的 `manifest.ts` | `tests/contract/import-boundaries.test.mjs` |
| 复用基座能力 | 模块复用登录守卫、应用壳与身份监听 | 路由生成器、`auth.subscribe` |

## 模块清单（manifest）

每个模块目录提供 `manifest.ts`，通过 `defineModule` 声明接入元数据：

```ts
import { defineModule } from '../../app/modules/module-contract';

export default defineModule({
  id: 'agent',
  routes: [],
  businessSlot: {
    component: () => import('./AgentRoute'),
    permission: 'business:agent:use',
  },
  devProxy: { prefix: '/api/agent', env: 'AGENT_PROXY_TARGET' },
});
```

`component` 必须使用懒加载函数（`() => Promise<{ default: ComponentType }>`），且 `manifest.ts` 顶层保持无副作用，以便生产构建在 `package.json` 的 `sideEffects` 配合下将 `devOnly` 模块完整 Tree-Shaking 剔除。

## 模块注册

所有模块清单统一在 `src/app/modules/registry.ts` 中导入并登记到开发与生产数组。普通项目及仅 API 项目不注册助手模块，也不安装聊天渲染依赖；需要对话界面时由初始化器装配 `src/modules/agent/`。

```ts
export const appModules: AppModule[] = import.meta.env.DEV
  ? [home, members, roles, integrationDemo, referenceExamples, designSystem, errorDemo]
  : [home, members, roles];
```

## 路由、布局与守卫

`create-module-router.tsx` 根据注册表自动生成路由树：

| 路由声明 | 实际守卫 | 布局 |
| --- | --- | --- |
| `public: true` 且未声明 `permission` | 无，直接渲染模块 | 不包裹 `AppShell` |
| 未公开且无 `permission` | `AuthGuard` | 默认使用 `AppShell` |
| 声明 `permission`，包括同时设置 `public: true` | 先 `AuthGuard`，再 `PermissionGuard` | 默认使用 `AppShell` |

- 受保护路由设置 `shell: false` 可去掉应用壳，守卫仍然生效。
- `layout?: 'contained' | 'fluid'` 控制主视口宽度：默认 `'contained'`（居中最大宽度 `1280px`，适用于标准数据与管理页），`'fluid'` 为全宽视口（适用于左右分屏工作台与对话产物画布）；
- `/login` 由基座提供（`base/auth/login-page/`），派生项目可按需替换；
- `platform.embedMode=iframe` 时自动注册 `/embed` 嵌入容器路由；
- 未知路径默认回退到 `/app`。

## 业务页操作区与独立页

- **侧栏/浮窗槽位**：`businessSlot?: { component: ModuleComponentLoader; permission: PermissionName }` 仅在带壳的业务页、用户菜单左侧挂载，按槽位自身权限独立判断（即使用户无台账权限，仍可使用已获授权的助手）。管理页面及未注册时不留空位。槽位初始仅加载触发按钮，用户首次打开时才懒加载完整会话与渲染器。
- **独立对话页**：如需独立页面，使用 `routes` 注册 `/chat` 与 `/chat/*`（均声明 `shell: false` 与 `permission: 'business:agent:use'`），并在 `nav` 添加同权限的 `/chat` 导航项。路由守卫会在调用页面加载器前校验权限。台账与助手授权相互独立，角色权限表单仅接受服务端目录返回的精确业务权限码；目录缺项时保留既有授权并暂停编辑。

## 首次打开与模型配置状态

未安装助手或仅 API 形态时，基座保留原有业务入口，不注册聊天组件。装配对话界面后，会话仍由所选应用后端维护；助手仅在用户打开界面且通过当前授权校验后，才向同源 `GET {prefix}/app` 拉取状态，不触发额外登录。`business:agent:use` 权限不会默认授予普通成员。

- `model_configured` 仅反映服务端模型配置状态：值为 `false` 时发送前提示未配置模型，字段缺失时提示无法核实，同时保留用户当前草稿并禁用发送与重试；已授权请求若收到 `503 model_not_configured` 按同样方式处理，待复核后再决定是否放行。
- 业务登录与台账查询不受模型状态影响；遇到 `401`、`403` 或切换账号时必须走身份清理流程，不得误判为模型未配置。模型地址、模型令牌、服务桥接令牌与数据库连接配置均严禁进入浏览器。
- 本机原生桥接默认使用受控回环地址；Docker Compose 环境需提供容器可达且证书链受信的 HTTPS 服务，不可将宿主机回环地址直接写入容器，也禁止关闭证书校验。根路径与子路径部署均通过宿主运行时的 API 基址访问，且 Agent 代理规则始终排在通用业务代理 `/api` 之前。

## 身份事件与状态清理

基座在登录、退出、切换账号或会话恢复失败时广播身份事件，模块应在挂载时订阅并在身份失效时清理敏感状态：

```ts
const dispose = runtime.auth.subscribe((event) => {
  if (event.type !== 'login') resetModuleState();
});
```

- **权限与导航**：独立业务默认从 `/app` 打开（示例 `home` 展示产线工装台账）。管理模块在路由上声明 `managementPermission` 决定用户菜单可见性与直达权限，页面内再结合细粒度动作权限与服务端 `read_only` 标记控制交互。开发示例模块不进入生产导航。
- **静默复核**：组件通过 `useCan` 订阅当前权限。切回窗口或从管理页返回业务页时不额外核验；闲置 5 分钟后的首次交互会触发静默复核，期间页面保持挂载，宿主 `apiClient` 会等待复核通过后再发出新受保护请求，模块无需自行维护计时器。跨标签页仅广播复核通知，当前身份始终以服务端 `/api/auth/me` 返回为准。
- **事件语义**：退出开始、跨标签通知、主动复核或权限变化会发出 `invalidated`；登录失效或退出确认后发出 `logout`；另有 `switch`、`restore-failed` 与 `login`。模块应在换人、失效或复核失败时立即丢弃本地敏感数据。注册表的 `onIdentityChange` 由 `ModuleIdentityBridge` 统一分发，仅清理已加载的模块绑定且须保持幂等，不得为执行清理而提前导入尚未加载的聊天分包。

## 开发代理

`manifest.ts` 中的 `devProxy: { prefix, env }` 仅描述模块需要的代理。Vite 按固定规则转发，未配置 `AGENT_PROXY_TARGET` 时拒绝 Agent 路径并返回 404。自行声明其他前缀不会注册代理，请求可能落入通用 `/api` 规则。

新增前缀需同步 `startup.json`、`.env.example`、`vite.config.ts`、`src/shared/config/deployment-paths.ts` 和 `deploy/nginx/site.conf.template`。在通用规则前匹配专用前缀，补充正常转发、未配置、越界拒绝与匹配顺序的契约测试。

## 契约测试

| 测试 | 守护的规则 |
| --- | --- |
| `tests/unit/module-registry.test.ts` | 模块目录与注册表一一对应、`id` 唯一、导航均指向真实路由 |
| `tests/contract/import-boundaries.test.mjs` | 基座禁止直接或动态导入业务模块，仅 `src/app/modules/registry.ts` 可导入模块清单 |
| `tests/contract/proxy-declarations.test.mjs` | 校验固定代理路径、顺序与拒绝规则，不逐项扫描模块清单 |
| `tests/e2e/agent-drawer.spec.ts` | 普通宿主首屏不预取聊天资源；派生侧栏覆盖模型状态、草稿、换人与断流续读 |
| `build` | `registry.ts` 通过 `import.meta.env.DEV` 限定开发模块，生产构建通过常量折叠和摇树优化剔除 `devOnly`。需另查产物内容 |
| `build:budget` | 检查未压缩 JS 的入口、单块和总量预算 |
