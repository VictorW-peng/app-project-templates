import { act, renderHook } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { expect, it } from 'vitest';

import { AppRuntimeProvider } from '@/app/providers/app-runtime-provider';
import { createAppRuntime } from '@/bootstrap/create-app-runtime';
import { useCan } from '@/shared/hooks/use-permission';
import { testRuntimeConfig } from '../helpers/runtime-fixture';
import { server } from '../setup/msw';

it('updates useCan from verified sessions without platform context or a script token', async () => {
  const permission = 'system:user:list';
  const user = { id: 7, username: 'op', display_name: 'op', roles: [], permissions: [permission] };
  let loggedIn = false;
  const markers: (string | null)[] = [];
  server.use(
    http.get('/api/auth/me', () =>
      loggedIn
        ? HttpResponse.json({ user, expires_in: 30 })
        : HttpResponse.json(
            { error: { code: 'unauthenticated', message: '', details: null } },
            { status: 401 },
          ),
    ),
    http.post('/api/auth/login', ({ request }) => {
      markers.push(request.headers.get('X-App-Client'));
      loggedIn = true;
      return HttpResponse.json(
        { user, expires_in: 30 },
        {
          headers: { 'Set-Cookie': 'app_session_test=fixture; Path=/api; HttpOnly; SameSite=Lax' },
        },
      );
    }),
    http.post('/api/auth/logout', ({ request }) => {
      markers.push(request.headers.get('X-App-Client'));
      loggedIn = false;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const runtime = await createAppRuntime({
    loadConfig: async () => ({
      ...testRuntimeConfig,
      auth: { required: true, loginPath: '/login' },
      permissions: { localDefaults: [] },
    }),
  });
  const session = runtime.auth.session!;
  const hook = renderHook(() => useCan(permission), {
    wrapper: ({ children }) => (
      <AppRuntimeProvider runtime={runtime}>{children}</AppRuntimeProvider>
    ),
  });
  try {
    expect(hook.result.current).toBe(false);
    await act(() => session.login({ username: 'op', password: 'secret-1' }));
    expect(hook.result.current).toBe(true);
    expect(runtime.auth.getToken()).toBeUndefined();
    await act(() => session.logout());
    expect(hook.result.current).toBe(false);
    expect(markers).toEqual(['browser', 'browser']);
  } finally {
    hook.unmount();
    session.dispose();
    runtime.router.dispose();
  }
});
