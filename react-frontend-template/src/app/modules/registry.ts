import type { AppModule } from './module-contract';

import designSystem from '../../modules/design-system/manifest';
import errorDemo from '../../modules/error/manifest';
import members from '../../modules/members/manifest';
import roles from '../../modules/roles/manifest';
import home from '../../modules/home/manifest';
import integrationDemo from '../../modules/integration-demo/manifest';
import referenceExamples from '../../modules/reference-examples/manifest';

// 模块注册表：一行一个模块。新增能力先建 src/modules/<id>/manifest.ts，再在此登记。
// devOnly 模块仅开发构建注册；生产构建经常量折叠摇树剔除，不进入产物。
export const appModules: AppModule[] = import.meta.env.DEV
  ? [home, members, roles, integrationDemo, referenceExamples, designSystem, errorDemo]
  : [home, members, roles];

export const activeModules = appModules.filter((module) => !module.devOnly || import.meta.env.DEV);

export type {
  AppModule,
  ModuleRoute,
  ModuleNavItem,
  AuthIdentityEvent,
  ModuleDevProxy,
} from './module-contract';
export { defineModule } from './module-contract';
