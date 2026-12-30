import { Fragment, Suspense, use, type ReactNode } from 'react';
import { Navigate } from 'react-router';
import { useAppRuntime } from '../../hooks/use-app-runtime';
import { useSession } from '../../hooks/use-session';
import { Button, Card, StateView } from '../../ui';

type GuardProps = { children: ReactNode; login?: boolean };

export function AuthGuard(props: GuardProps) {
  return (
    <Suspense
      fallback={
        <main className="session-status" role="status" aria-busy="true">
          正在核验登录状态…
        </main>
      }
    >
      <SessionContent {...props} />
    </Suspense>
  );
}

function SessionContent({ children, login = false }: GuardProps) {
  const runtime = useAppRuntime();
  const current = useSession();
  const { session } = runtime.auth;
  const loginPath = runtime.config.auth.loginPath;
  if (!current || !session) {
    return login || !runtime.config.auth.required || runtime.auth.getToken() ? (
      children
    ) : (
      <Navigate replace to={loginPath} />
    );
  }
  if (current.status === 'checking' && current.pending) use(current.pending);
  if (current.status === 'authenticated')
    return login ? (
      <Navigate replace to="/app" />
    ) : (
      <Fragment key={current.revision}>{children}</Fragment>
    );
  if (current.status === 'isolated')
    return <Navigate replace to={loginPath + '#xj-' + current.result} />;
  if (current.status === 'anonymous' || current.status === 'logging-in')
    return login ? children : <Navigate replace to={loginPath} />;
  if (current.status === 'failed' || current.status === 'logout-failed') {
    const logout = current.status === 'logout-failed';
    return (
      <main className="session-status">
        <Card padding="none">
          <StateView
            kind="error"
            headingAs="h1"
            title={logout ? '尚未确认退出登录' : '暂时无法核验登录状态'}
            description={current.error.userMessage}
            action={
              <Button
                variant="primary"
                onClick={() =>
                  void (logout ? session.logout(current).catch(() => undefined) : session.recheck())
                }
              >
                {logout ? '重试退出' : '重新核验'}
              </Button>
            }
          />
        </Card>
      </main>
    );
  }
  return (
    <main className="session-status" role="status" aria-busy="true">
      {current.status === 'logging-out' ? '正在退出登录…' : '正在核验登录状态…'}
    </main>
  );
}
