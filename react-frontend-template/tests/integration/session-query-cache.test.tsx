import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useQuery } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '@/modules/roles/RolesPage';
import '@/modules/members/MembersPage';
import { App } from '@/app/App';
import { createAppRuntime, type AppRuntime } from '@/bootstrap/create-app-runtime';
import { AuthGuard } from '@/shared/components/auth-guard/AuthGuard';
import { useAppRuntime } from '@/shared/hooks/use-app-runtime';
import { testRuntimeConfig } from '../helpers/runtime-fixture';
import { server } from '../setup/msw';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

let runtime: AppRuntime | undefined;

afterEach(() => {
  cleanup();
  runtime?.auth.session?.dispose();
  runtime?.router.dispose();
  runtime?.queryClient.clear();
  runtime = undefined;
  history.replaceState({}, '', '/');
});

async function start(path: string) {
  history.replaceState({}, '', path);
  runtime = await createAppRuntime({
    loadConfig: async () => ({
      ...testRuntimeConfig,
      auth: { required: true, loginPath: '/login' },
      permissions: { localDefaults: [] },
    }),
  });
  return render(<App runtime={runtime} />);
}

const adminUser = {
  id: 7,
  username: 'admin',
  display_name: '应用管理员',
  roles: ['admin'],
  permissions: ['*:*:*'],
};

describe('routine revalidation query cache reuse', () => {
  it('clears cached business data when returning from management with revoked permissions', async () => {
    let grants = ['*:*:*'];
    server.use(
      http.get('/api/auth/me', () =>
        HttpResponse.json({ user: { ...adminUser, permissions: grants }, expires_in: 300 }),
      ),
      http.get('/api/business/example', () =>
        HttpResponse.json({
          code: 200,
          msg: 'ok',
          data: { items: [{ id: 1, title: '定位夹具', description: '一车间' }] },
        }),
      ),
      http.get('/api/admin/roles', () =>
        HttpResponse.json({ code: 200, msg: 'ok', rows: [], total: 0 }),
      ),
      http.get('/api/admin/permissions', () =>
        HttpResponse.json({ code: 200, msg: 'ok', data: [] }),
      ),
    );

    await start('/app');
    expect(await screen.findByText('定位夹具')).toBeTruthy();

    await act(async () => {
      await runtime!.router.navigate('/admin/roles');
    });
    expect(await screen.findByText('暂无角色')).toBeTruthy();

    grants = ['system:role:list'];
    await act(async () => {
      await runtime!.router.navigate('/app');
    });

    expect(await screen.findByText('暂无业务访问权限')).toBeTruthy();
    expect(screen.queryByText('定位夹具')).toBeNull();
    expect(runtime!.queryClient.getQueryData(['business', 'example'])).toBeUndefined();
    expect(runtime!.queryClient.getQueryData(['roles', 1])).toBeUndefined();
  });

  it('keeps role-options in MemberForm across focus and preserves gcTime 0 after modal close', async () => {
    let optionCalls = 0;
    const optionGate = deferred();
    let holdOptions = false;
    let optionsPayload = [{ id: 5, key: 'tool-reader', name: '查阅员' }];

    server.use(
      http.get('/api/auth/me', () => HttpResponse.json({ user: adminUser, expires_in: 300 })),
      http.get('/api/admin/members', () =>
        HttpResponse.json({ code: 200, msg: 'ok', rows: [], total: 0 }),
      ),
      http.get('/api/admin/members/role-options', async () => {
        optionCalls++;
        if (holdOptions) await optionGate.promise;
        return HttpResponse.json({
          code: 200,
          msg: 'ok',
          rows: optionsPayload,
          total: optionsPayload.length,
        });
      }),
    );

    await start('/admin/members');
    fireEvent.click(await screen.findByText('新建成员'));
    const readerOption = await screen.findByLabelText(/查阅员/);
    fireEvent.click(readerOption);
    fireEvent.change(screen.getByLabelText('登录账号'), { target: { value: 'draft-user' } });

    holdOptions = true;
    optionsPayload = [...optionsPayload, { id: 6, key: 'tool-editor', name: '维护员' }];

    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });

    expect(await screen.findByLabelText<HTMLInputElement>(/查阅员/)).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>(/查阅员/).checked).toBe(true);
    expect(screen.getByDisplayValue('draft-user')).toBeTruthy();
    await vi.waitFor(() => expect(optionCalls).toBe(2));

    await act(async () => {
      optionGate.resolve();
    });
    expect(await screen.findByLabelText(/维护员/)).toBeTruthy();

    fireEvent.click(screen.getByText('取消'));
    fireEvent.click(await screen.findByText('放弃修改'));
    await vi.waitFor(() => {
      expect(runtime!.queryClient.getQueryData(['role-options'])).toBeUndefined();
    });
  });

  it('refreshes an active query component that does not subscribe to session after Suspense resume', async () => {
    let fetchCount = 0;
    let payload = 'initial-value';

    server.use(
      http.get('/api/auth/me', () => HttpResponse.json({ user: adminUser, expires_in: 300 })),
      http.get('/api/pure-widget', () => {
        fetchCount++;
        return HttpResponse.json({ value: payload });
      }),
    );

    function PureQueryWidget() {
      const { apiClient } = useAppRuntime();
      const query = useQuery({
        queryKey: ['pure-widget'],
        queryFn: ({ signal }) => apiClient.get<{ value: string }>('/pure-widget', { signal }),
      });
      if (query.isPending) return <p>loading-widget</p>;
      return <p data-testid="widget-value">{query.data?.value}</p>;
    }

    runtime = await createAppRuntime({
      loadConfig: async () => ({
        ...testRuntimeConfig,
        auth: { required: true, loginPath: '/login' },
        permissions: { localDefaults: [] },
      }),
    });

    const { QueryClientProvider } = await import('@tanstack/react-query');
    const { AppRuntimeProvider } = await import('@/app/providers/app-runtime-provider');
    const { MemoryRouter } = await import('react-router');
    render(
      <MemoryRouter>
        <AppRuntimeProvider runtime={runtime}>
          <QueryClientProvider client={runtime.queryClient}>
            <AuthGuard>
              <PureQueryWidget />
            </AuthGuard>
          </QueryClientProvider>
        </AppRuntimeProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('initial-value')).toBeTruthy();
    expect(fetchCount).toBe(1);

    payload = 'updated-after-focus';
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });

    expect(await screen.findByText('updated-after-focus')).toBeTruthy();
    expect(fetchCount).toBe(2);
  });
});
