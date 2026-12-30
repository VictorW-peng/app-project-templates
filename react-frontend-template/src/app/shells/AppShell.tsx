import { ArrowLeft } from 'lucide-react';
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
import { Button, buttonClassName, Card, Segmented, StateView } from '../../shared/ui';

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
      <Card padding="none">
        <StateView
          kind="forbidden"
          headingAs="h1"
          title="访问被拒绝"
          description="本次操作未获授权，已重新核验当前权限。"
          action={
            <Button onClick={() => void runtime.auth.session?.recheck()}>重新加载</Button>
          }
        />
      </Card>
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
    <Link className={buttonClassName({ variant: 'secondary', size: 'sm' })} to={from}>
      <ArrowLeft size={14} aria-hidden="true" />
      返回业务
    </Link>
  );
  return (
    <ShellLayout
      title={runtime.config.app.name}
      headerTitle={pageTitle}
      layout={route?.layout}
      navigation={required ? <nav aria-label="应用导航">{back}</nav> : undefined}
      headerActions={
        <>
          {!required &&
            links.map(
              ({ path, label, permission, routePermission }) =>
                (!permission || permissions.can(permission)) &&
                (!routePermission || permissions.can(routePermission)) && (
                  <Link
                    key={path}
                    className={buttonClassName({ variant: 'secondary', size: 'sm' })}
                    to={path}
                  >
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
            <Card padding="none">
              <StateView
                kind="forbidden"
                headingAs="h1"
                title={`无权访问「${route.title}」`}
                description="当前账号没有访问此页面的权限，请联系应用管理员。"
                action={back}
              />
            </Card>
          }
        >
          <nav className="admin-nav-bar" aria-label="应用管理页面切换">
            <Segmented
              value={location.pathname}
              options={management.map((item) => ({
                value: item.path,
                label: item.title ?? item.path,
                to: item.path,
                state: { from },
              }))}
            />
          </nav>
          {content}
        </PermissionGuard>
      ) : (
        content
      )}
    </ShellLayout>
  );
}
