import { ArrowLeftOutlined } from '@ant-design/icons';
import { lazy, Suspense, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { activeModules } from '../modules/registry';
import type { ModuleRoute } from '../modules/module-contract';
import { useAppRuntime } from '../providers/app-runtime-provider';
import { usePermission } from '../../shared/hooks/use-permission';
import { ShellLayout } from './ShellLayout';
import { UserMenu } from './UserMenu';
import { PermissionGuard } from '../../shared/components/permission-guard/PermissionGuard';
import { useSession } from '../../shared/hooks/use-session';

const routes = activeModules.flatMap((module) => module.routes);
const slots = activeModules.flatMap(({ id, businessSlot }) =>
  businessSlot
    ? [{ id, permission: businessSlot.permission, Slot: lazy(businessSlot.component) }]
    : [],
);
const links = activeModules.flatMap(({ devOnly, nav, routes }) =>
  devOnly
    ? []
    : (nav ?? []).flatMap((link) => {
        const route = routes.find((item) => item.path === link.path && item.shell === false);
        return route ? [{ ...link, routePermission: route.permission }] : [];
      }),
);

function businessLocation(path: unknown) {
  if (typeof path !== 'string') return '/app';
  const [pathname] = path.split(/[?#]/);
  return routes.some(
    (route) => route.path === pathname && !route.managementPermission && !route.public,
  )
    ? path
    : '/app';
}

export function AppShell({
  children,
  pageTitle,
  route,
}: {
  children: ReactNode;
  pageTitle?: string;
  route?: ModuleRoute;
}) {
  const runtime = useAppRuntime();
  const permissions = usePermission();
  const location = useLocation();
  const current = useSession();
  const content =
    current?.status === 'authenticated' && current.deniedPath === window.location.pathname ? (
      <section className="surface-card state-card" role="alert">
        <h1>访问被拒绝</h1>
        <p>本次操作未获授权，已重新核验当前权限。</p>
        <button className="btn btn--secondary" onClick={() => void runtime.auth.session?.recheck()}>
          重新加载
        </button>
      </section>
    ) : (
      children
    );
  const management = routes.filter(
    (item) => item.managementPermission && permissions.can(item.managementPermission),
  );
  const required = route?.managementPermission;
  const from = businessLocation(
    required ? location.state?.from : location.pathname + location.search + location.hash,
  );
  const back = (
    <Link className="btn btn--secondary" to={from}>
      <ArrowLeftOutlined />
      返回业务
    </Link>
  );
  return (
    <ShellLayout
      title={runtime.config.app.name}
      headerTitle={pageTitle}
      navigation={required ? <nav aria-label="应用导航">{back}</nav> : undefined}
      headerActions={
        <>
          {!required &&
            links.map(
              ({ path, label, permission, routePermission }) =>
                (!permission || permissions.can(permission)) &&
                (!routePermission || permissions.can(routePermission)) && (
                  <Link key={path} className="btn btn--secondary" to={path}>
                    {label}
                  </Link>
                ),
            )}
          {!required &&
            slots.map(
              ({ id, permission, Slot }) =>
                permissions.can(permission) && (
                  <Suspense key={id} fallback={null}>
                    <Slot />
                  </Suspense>
                ),
            )}
          <UserMenu routes={management} from={from} />
        </>
      }
    >
      {required ? (
        <PermissionGuard
          permission={required}
          fallback={
            <section className="surface-card state-card" role="alert">
              <h1>无权访问「{route.title}」</h1>
              <p>当前账号没有访问此页面的权限，请联系应用管理员。</p>
              {back}
            </section>
          }
        >
          <nav className="admin-nav-bar" aria-label="应用管理页面切换">
            <div className="segmented">
              {management.map((item) => (
                <Link
                  key={item.path}
                  className="segmented__tab"
                  state={{ from }}
                  to={item.path}
                  aria-current={item.path === location.pathname ? 'page' : undefined}
                >
                  {item.title}
                </Link>
              ))}
            </div>
          </nav>
          {content}
        </PermissionGuard>
      ) : (
        content
      )}
    </ShellLayout>
  );
}
