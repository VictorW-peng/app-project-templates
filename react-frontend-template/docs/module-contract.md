# 模块契约（module contract）

前端基座按「可插拔模块」组织业务能力。一个 `src/modules/<id>/` 目录就是一个能力单元
（agent 对话、业务功能、嵌入页、开发样例）。基座负责装配，模块负责内容。

## 四条规则

| 规则 | 含义 | 机制 |
| --- | --- | --- |
| 零侵入接入 | 新增能力只碰两处：放入目录、注册一行 | `src/app/modules/registry.ts` |
| 零残留移除 | 删目录 + 删注册行，路由/导航/守卫全部消失 | 注册表是唯一事实源 |
| 单向依赖 | `src/base` 与 `src/shared` 永不导入 `src/modules`；`src/app` 仅通过唯一注册表 `src/app/modules/registry.ts` 导入各模块 `manifest.ts` | `tests/contract/import-boundaries.test.mjs` |
| 不重复样板 | 模块不写守卫、壳、代理与身份钩子 | 路由生成器统一包裹；`auth.subscribe`；env 代理钩子 |

## 模块清单（manifest）

每个模块目录提供 `manifest.ts`：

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

`component` 是加载器函数（`() => Promise<{ default: ComponentType }>`），manifest 顶层保持无副作用，
生产构建才能把 devOnly 模块整体摇树剔除（由 `package.json` 的 `sideEffects` 声明支撑）。

## 注册

只在 `src/app/modules/registry.ts` 导入清单，同时加入开发和生产数组。普通项目及仅 API 项目不注册助手，也不复制聊天依赖。带界面的项目由初始化器装入 `src/modules/agent/`。

```ts
export const appModules: AppModule[] = import.meta.env.DEV
  ? [home, members, roles, integrationDemo, referenceExamples, designSystem, errorDemo]
  : [home, members, roles];
```

## 路由与守卫

`create-module-router.tsx` 由注册表生成路由：

- 模块路由默认包裹 `AuthGuard`（`public: true` 跳过）与极简 `AppShell`（`shell: false` 跳过）；
- `layout?: 'contained' | 'fluid'` 控制主视口宽度：默认 `'contained'`（居中最大宽 `1280px`，适配标准数据与管理页），`'fluid'` 为全宽视口（适配左右分屏工作台与对话产物画布）；
- `/login` 由基座提供（`base/auth/login-page/`），派生项目可替换；
- `embedMode=iframe` 时注册 `/embed` 基座嵌入路由；
- 未知路径回退 `/app`。

## 业务页操作区

`businessSlot?: { component: ModuleComponentLoader; permission: PermissionName }` 只在有壳的业务页、用户菜单左侧挂载。按槽自身权限判断，台账无权时仍可使用获准的助手。管理区和未注册时不留占位。槽仅加载触发按钮，首次打开再加载会话和渲染器。

独立页改用 `routes` 注册 `/chat`、`/chat/*`，两条都声明 `shell: false` 及 `permission: 'business:agent:use'`，再给 `nav` 增加同权的 `/chat` 链接。守卫在调用页面加载器之前检查权限。台账与助手授权独立，角色表单仅接受服务端目录中的确切业务码。目录缺项时保留既有授权并暂停编辑。

## 首次启动与模型状态

未安装助手或仅 API 时保留现有业务入口，不注册聊天组件。由初始化器装配界面后，当前会话仍由选定的会话服务提供。助手只有在打开界面、核验当前授权后才请求同源 `GET {prefix}/app`。侧栏不触发额外登录。独立权限 `business:agent:use` 不随追加默认授给普通用户。

`model_configured` 仅描述服务端模型配置。为 false 时发送前提示未配置，缺失时提示无法核实，保留当前用户草稿并停用发送和重试。已获权请求若遇 503 `model_not_configured` 同样处理，复核后再决定是否放行。登录与工装查询仍按原权限工作。401、403 或换人须走身份清理，不能当作缺模型。模型地址、令牌、桥接令牌和数据库配置都不进入浏览器。

本机原生桥接使用受控回环地址。Compose 需要容器可达且证书链受信的 HTTPS 服务，无法满足时使用本机原生回环。不要将宿主回环地址直接放入容器，不关闭证书校验。根路径与子路径均通过宿主运行时的 API 基址访问，代理保持在通用业务路由之前。

## 身份事件

基座在登录、退出、切换账号、会话恢复失败时发布事件；模块在挂载时订阅：

```ts
const dispose = runtime.auth.subscribe((event) => {
  if (event.type !== 'login') resetModuleState();
});
```

独立业务默认从 `/app` 打开，示例 `home` 负责展示服务器台账。管理模块在路由中声明 `managementPermission` 作为入口及直达页面所需的查看权限。应用壳从注册表按当前授权生成用户菜单和管理页切换项。页面内仍按动作权限与服务端 `read_only` 控制具体操作。业务返回地址只取已注册的站内业务路由。开发示例不进入生产导航。

独立网页通过 `useCan` 获取当前权限。切回窗口或从管理页返回业务时，不额外核验登录。闲置 5 分钟后首次操作触发静默核验，已有页面保持挂载，宿主 `apiClient` 会等待核验通过再发出新的受保护请求。模块无需自行计时。跨标签只传递复核通知，当前身份始终取自服务端 me。

退出开始、跨标签通知、主动复核或权限变化会触发 `invalidated`。登录失效或退出确认后发出 `logout`。另有 `switch`、`restore-failed` 和 `login`。模块应在换人、失效或核验失败时丢弃本地敏感状态。注册表的 `onIdentityChange` 由 `ModuleIdentityBridge` 分发，只清理已加载的绑定，重复通知必须幂等。不得为清理而首次导入聊天包。

## 开发代理

模块声明 `devProxy: { prefix, env }` 只是**声明**：`vite.config.ts` 仍只认对应环境变量
（如 `AGENT_PROXY_TARGET`），为空时对应路径返回 404。`tests/contract/proxy-declarations.test.mjs`
校验声明与 vite 规则一致，且 agent 规则必须排在通用 `/api` 规则之前。

## 契约测试

| 测试 | 守护的规则 |
| --- | --- |
| `tests/unit/module-registry.test.ts` | 目录 ↔ 注册表一一对应、id 唯一、nav 引用真实路由 |
| `tests/contract/import-boundaries.test.mjs` | base/shared/app 不 import modules（含动态 import） |
| `tests/contract/proxy-declarations.test.mjs` | devProxy 声明与 vite 规则一致、顺序正确 |
| `tests/e2e/agent-drawer.spec.ts` | 普通宿主不预取聊天。派生侧栏覆盖模型状态、草稿、换人与重连 |
| `build:budget` | 生产包不包含 devOnly 模块，总量不超过预算 |
