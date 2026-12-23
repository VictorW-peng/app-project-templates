import type { ComponentType } from 'react';

import type { PermissionName } from '../../platform/permissions/permission-runtime';

/**
 * 可插拔模块契约。一个 modules/<id>/ 目录 = 一个能力；
 * 接入 = 放入目录并在 registry.ts 注册一行，移除 = 删目录并删那一行。
 */
/** 页面组件加载器；manifest 顶层保持无副作用，生产构建才能摇树剔除 devOnly 模块。 */
export type ModuleComponentLoader = () => Promise<{ default: ComponentType }>;

export interface ModuleRoute {
  /** 浏览器完整路径，例如 /app/orders。 */
  path: string;
  component: ModuleComponentLoader;
  /** 跳过登录守卫；仅用于公开页。 */
  public?: boolean;
  /** 路由展示名，供诊断与后续装配使用。 */
  title?: string;
  /** 不包裹应用壳，整页交给模块自己（如对话页）。 */
  shell?: boolean;
}

export interface ModuleNavItem {
  label: string;
  path: string;
  permission?: PermissionName;
}

export interface AuthIdentityEvent {
  type: 'login' | 'logout' | 'switch' | 'restore-failed';
}

export interface ModuleDevProxy {
  /** 代理前缀，例如 /api/agent。 */
  prefix: string;
  /** 提供目标地址的环境变量名，例如 AGENT_PROXY_TARGET。 */
  env: string;
}

export interface AppModule {
  id: string;
  routes: ModuleRoute[];
  nav?: ModuleNavItem[];
  /** 登录、退出、切换账号、恢复失败时由平台调用。 */
  onIdentityChange?: (event: AuthIdentityEvent) => void;
  /** 声明开发代理需求；tests/contract/proxy-declarations 会校验 vite.config.ts。 */
  devProxy?: ModuleDevProxy;
  /** 仅开发环境注册。 */
  devOnly?: boolean;
}

export function defineModule(module: AppModule): AppModule {
  return module;
}