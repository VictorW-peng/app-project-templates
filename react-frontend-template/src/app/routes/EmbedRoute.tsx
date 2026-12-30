import { lazy, Suspense } from 'react';
import { activeModules } from '../modules/registry';
import { EmbedShell } from '../shells/EmbedShell';

const routes = activeModules.flatMap((module) => module.routes);
const defaultBusinessRoute =
  routes.find((route) => route.path === '/app') ??
  routes.find((route) => !route.public && !route.managementPermission);

const DefaultBusinessPage = defaultBusinessRoute ? lazy(defaultBusinessRoute.component) : null;

/** iframe 嵌入形态的容器路由；仅在 embedMode=iframe 时由路由生成器注册。 */
export function EmbedRoute() {
  return (
    <EmbedShell>
      {DefaultBusinessPage ? (
        <Suspense fallback={<p aria-busy="true">正在加载页面…</p>}>
          <DefaultBusinessPage />
        </Suspense>
      ) : null}
    </EmbedShell>
  );
}
