import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { createAppRuntime, type AppRuntime } from '@/bootstrap/create-app-runtime';
import { testRuntimeConfig } from '../helpers/runtime-fixture';
import { server } from '../setup/msw';

const fixture = vi.hoisted(() => ({ change: vi.fn(), load: vi.fn() }));
vi.mock('@/app/modules/registry', async (original) => {
  const source = await original<typeof import('@/app/modules/registry')>();
  const permission = 'business:agent:use';
  const component = async () => {
    fixture.load();
    return { default: () => <input aria-label="助手草稿" /> };
  };
  return {
    ...source,
    activeModules: [
      ...source.activeModules,
      {
        id: 'test-slot',
        routes: [{ path: '/chat', permission, shell: false, component }],
        nav: [{ path: '/chat', permission, label: '独立助手' }],
        businessSlot: { component, permission },
        onIdentityChange: fixture.change,
      },
    ],
  };
});

let runtime: AppRuntime;
const agent = 'business:agent:use';
const ledger = 'business:example:query';
let member = 7;
let grants: string[];
async function start(permissions: string[], path = '/app') {
  member = 7;
  grants = permissions;
  server.use(
    http.get('/api/auth/me', () =>
      HttpResponse.json({
        user: {
          id: member,
          username: 'member',
          display_name: '成员',
          roles: [],
          permissions: grants,
        },
        expires_in: 1800,
      }),
    ),
  );
  history.replaceState({}, '', path);
  runtime = await createAppRuntime({
    loadConfig: async () => ({
      ...testRuntimeConfig,
      auth: { required: true, loginPath: '/login' },
      permissions: { localDefaults: [] },
    }),
  });
  render(<App runtime={runtime} />);
}
afterEach(() => {
  cleanup();
  runtime?.dispose?.();
  runtime?.auth.session?.dispose();
  runtime?.router.dispose();
  vi.clearAllMocks();
  vi.useRealTimers();
  history.replaceState({}, '', '/');
});

it('guards both the slot loader and direct shell-free route independently of ledger permissions', async () => {
  await start([], '/chat');
  expect(await screen.findByText('无权访问')).toBeTruthy();
  expect(fixture.load).not.toHaveBeenCalled();
  await act(async () => {
    await runtime.router.navigate('/app');
  });
  expect(await screen.findByText('暂无业务访问权限')).toBeTruthy();
  expect(screen.queryByText('独立助手')).toBeNull();
  expect(fixture.load).not.toHaveBeenCalled();
  grants = [agent];
  await act(async () => runtime.auth.session!.recheck());
  expect(await screen.findByLabelText('助手草稿')).toBeTruthy();
  expect(screen.getByText('暂无业务访问权限')).toBeTruthy();
  fireEvent.click(screen.getByText('独立助手'));
  await vi.waitFor(() => expect(runtime.router.state.location.pathname).toBe('/chat'));
  expect(await screen.findByLabelText('助手草稿')).toBeTruthy();
  expect(screen.queryByText('暂无业务访问权限')).toBeNull();
});

it('retains an open slot across normal focus and unchanged idle check, resets on switch and before logout', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  await start([agent]);
  expect(fixture.change).toHaveBeenCalledWith({ type: 'login' });
  fixture.change.mockClear();
  const draft = await screen.findByLabelText('助手草稿');
  fireEvent.change(draft, { target: { value: '本次编辑' } });
  await act(async () => {
    window.dispatchEvent(new Event('focus'));
  });
  expect(screen.getByDisplayValue('本次编辑')).toBe(draft);
  expect(fixture.change).not.toHaveBeenCalled();

  await act(async () => {
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    window.dispatchEvent(new MouseEvent('click'));
  });
  expect(screen.getByDisplayValue('本次编辑')).toBe(draft);
  expect(fixture.change).not.toHaveBeenCalled();

  member++;
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    window.dispatchEvent(new MouseEvent('click'));
  });
  await vi.waitFor(() => expect(screen.queryByDisplayValue('本次编辑')).toBeNull());
  expect(fixture.change).toHaveBeenCalledWith({ type: 'switch' });
  fixture.change.mockClear();
  server.use(http.post('/api/auth/logout', () => new HttpResponse(null, { status: 204 })));
  await act(async () => {
    const pending = runtime.auth.session!.logout();
    expect(fixture.change).toHaveBeenCalledWith({ type: 'invalidated' });
    await pending;
  });
  expect(fixture.change.mock.calls).toEqual([[{ type: 'invalidated' }], [{ type: 'logout' }]]);
});

it('isolates a revoked slot on idle check and never carries a draft through a same-member hard recheck', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  await start([agent]);
  const draft = await screen.findByLabelText('助手草稿');
  fireEvent.change(draft, { target: { value: '上次登录' } });
  await act(async () => runtime.auth.session!.recheck());
  expect(fixture.change).toHaveBeenCalledWith({ type: 'invalidated' });
  expect(screen.queryByDisplayValue('上次登录')).toBeNull();
  expect(await screen.findByLabelText('助手草稿')).toBeTruthy();
  grants = [];
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    window.dispatchEvent(new MouseEvent('click'));
  });
  await vi.waitFor(() => expect(screen.queryByLabelText('助手草稿')).toBeNull());
  expect(screen.queryByText('独立助手')).toBeNull();
});

it('renders both exact catalog grants, preserves unsaved edits on focus and submits the checked subset', async () => {
  const role = { id: 4, key: 'reader', name: '查阅员', read_only: false, permissions: [ledger] };
  let saved: unknown;
  server.use(
    http.get('/api/admin/roles', () =>
      HttpResponse.json({ code: 200, msg: '', rows: [role], total: 1 }),
    ),
    http.get('/api/admin/permissions', () =>
      HttpResponse.json({
        code: 200,
        msg: '',
        data: [
          { code: ledger, label: '查台账' },
          { code: agent, label: '使用助手' },
        ],
      }),
    ),
    http.put('/api/admin/roles/4/permissions', async ({ request }) => {
      saved = await request.json();
      role.permissions = [agent];
      return HttpResponse.json({ code: 200, msg: '', data: role });
    }),
  );
  await start(['system:role:list', 'system:role:edit', agent], '/admin/roles');
  fireEvent.click(await screen.findByLabelText(/使用助手/));
  expect(screen.queryByLabelText('助手草稿')).toBeNull();
  fireEvent.click(screen.getByLabelText(/查台账/));
  await act(async () => {
    window.dispatchEvent(new Event('focus'));
  });
  expect((await screen.findByLabelText<HTMLInputElement>(/使用助手/)).checked).toBe(true);
  expect(screen.getByText('有未保存的修改')).toBeTruthy();
  fireEvent.click(screen.getByText('保存权限'));
  expect(await screen.findByText('已保存「查阅员」的权限')).toBeTruthy();
  expect(saved).toEqual({ permissions: [agent] });
});
