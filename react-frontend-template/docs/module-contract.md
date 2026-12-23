# 模块契约（module contract）

前端基座按「可插拔模块」组织业务能力。一个 `src/modules/<id>/` 目录就是一个能力单元
（agent 对话、业务功能、嵌入页、开发样例）。基座负责装配，模块负责内容。

## 四条规则

| 规则 | 含义 | 机制 |
| --- | --- | --- |
| 零侵入接入 | 新增能力只碰两处：放入目录、注册一行 | `src/app/modules/registry.ts` |
| 零残留移除 | 删目录 + 删注册行，路由/导航/守卫全部消失 | 注册表是唯一事实源 |
| 单向依赖 | 模块依赖平台与 shared；平台永不 import 模块 | `tests/contract/import-boundaries.test.mjs` |
| 不重复样板 | 模块不写守卫、壳、代理与身份钩子 | 路由生成器统一包裹；`auth.subscribe`；env 代理钩子 |

## 模块清单（manifest）

每个模块目录提供 `manifest.ts`：

```ts
import { lazy } from 'react';
import { defineModule } from '../../app/modules/module-contract';

export default defineModule({
  id: 'agent',                                   // 必须与目录名一致（契约测试校验）
  routes: [
    { path: '/chat/*', component: () => import('./AgentRoute') },   // 完整浏览器路径
  ],
  nav: [{ label: '助手', path: '/chat', permission: 'agent:chat' }], // 可省：无导航的模块
  onIdentityChange: (event) => reset(),          // 可省：login/logout/switch/restore-failed
  devProxy: { prefix: '/api/agent', env: 'AGENT_PROXY_TARGET' }, // 可省：声明式代理
  devOnly: false,                                // true 时仅开发构建注册
  shell: true,                                   // 默认 true；false 时整页交给模块
});
```

`component` 是加载器函数（`() => Promise<{ default: ComponentType }>`），manifest 顶层保持无副作用，
生产构建才能把 devOnly 模块整体摇树剔除（由 `package.json` 的 `sideEffects` 声明支撑）。

## 注册

`src/app/modules/registry.ts` 一行一个模块：

```ts
export const appModules: AppModule[] = [home, integrationDemo, referenceExamples, errorDemo];
```

## 路由与守卫

`create-module-router.tsx` 由注册表生成路由：

- 模块路由默认包裹 `AuthGuard`（`public: true` 跳过）与极简 `AppShell`（`shell: false` 跳过）；
- `/login` 由平台提供（`platform/auth/login-page/`），派生项目可替换；
- `embedMode=iframe` 时注册 `/embed` 平台嵌入路由；
- 未知路径回退 `/app`。

## 身份事件

平台在登录、退出、切换账号、会话恢复失败时发布事件；模块在挂载时订阅：

```ts
const dispose = runtime.auth.subscribe((event) => {
  if (event.type === 'logout' || event.type === 'switch') resetModuleState();
});
```

平台层不感知任何具体模块（`ModuleIdentityBridge` 在 app 装配层接线）。

## 开发代理

模块声明 `devProxy: { prefix, env }` 只是**声明**：`vite.config.ts` 仍只认对应环境变量
（如 `AGENT_PROXY_TARGET`），为空时代理不存在。`tests/contract/proxy-declarations.test.mjs`
校验声明与 vite 规则一致，且 agent 规则必须排在通用 `/api` 规则之前。

## 契约测试

| 测试 | 守护的规则 |
| --- | --- |
| `tests/unit/module-registry.test.ts` | 目录 ↔ 注册表一一对应、id 唯一、nav 引用真实路由 |
| `tests/contract/import-boundaries.test.mjs` | platform/shared/app 不 import modules（含动态 import） |
| `tests/contract/proxy-declarations.test.mjs` | devProxy 声明与 vite 规则一致、顺序正确 |
| `build:budget` | 生产包不包含 devOnly 模块，总量不超过预算 |