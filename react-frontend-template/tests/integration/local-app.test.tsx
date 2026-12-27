import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { it, expect, afterEach } from 'vitest';
import '@/modules/roles/RolesPage';
import '@/modules/members/MembersPage';
import { App } from '@/app/App';
import { createAppRuntime, type AppRuntime } from '@/bootstrap/create-app-runtime';
import { testRuntimeConfig } from '../helpers/runtime-fixture';
import { server } from '../setup/msw';

let runtime: AppRuntime;
afterEach(() => {
  cleanup();
  runtime?.auth.session?.dispose();
  runtime?.router.dispose();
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
  render(<App runtime={runtime} />);
}

const user = {
  id: 7,
  username: 'op',
  display_name: '操作员',
  roles: [],
  permissions: ['business:example:query'],
};
const unauthenticated = () =>
  HttpResponse.json(
    { error: { code: 'unauthenticated', message: '', details: null } },
    { status: 401 },
  );

it('requires only account and password and loads the server ledger after me', async () => {
  let signedIn = false;
  let fields: string[] = [];
  server.use(
    http.get('/api/auth/me', () =>
      signedIn ? HttpResponse.json({ user, expires_in: 300 }) : unauthenticated(),
    ),
    http.post('/api/auth/login', async ({ request }) => {
      fields = Object.keys((await request.json()) as object);
      signedIn = true;
      return HttpResponse.json({ user, expires_in: 300 });
    }),
    http.get('/api/business/example', () =>
      HttpResponse.json({
        code: 200,
        msg: 'ok',
        data: { items: [{ id: 3, title: '校准治具', description: '装配区' }] },
      }),
    ),
  );
  await start('/app');
  const account = await screen.findByLabelText('账号');
  expect(document.querySelectorAll('form input')).toHaveLength(2);
  fireEvent.change(account, { target: { value: 'op' } });
  fireEvent.change(screen.getByLabelText('密码'), { target: { value: 'example-password' } });
  fireEvent.submit(account.closest('form')!);
  expect(await screen.findByText('校准治具')).toBeTruthy();
  expect(fields.sort()).toEqual(['password', 'username']);
  expect(screen.queryByText('成员管理')).toBeNull();
});

it('denies direct management visits without mounting the protected list', async () => {
  server.use(http.get('/api/auth/me', () => HttpResponse.json({ user, expires_in: 300 })));
  await start('/admin/roles');
  expect(await screen.findByText(/无权访问「角色与权限」/)).toBeTruthy();
  expect(screen.queryByText('新建角色')).toBeNull();
});

it('keeps verification failure separate from an anonymous session', async () => {
  server.use(
    http.get('/api/auth/me', () =>
      HttpResponse.json(
        { error: { code: 'internal_error', message: '', details: null } },
        { status: 500 },
      ),
    ),
  );
  await start('/app');
  expect(await screen.findByText('暂时无法核验登录状态')).toBeTruthy();
  expect(screen.queryByLabelText('密码')).toBeNull();
});

const adminSession = () =>
  HttpResponse.json({ user: { ...user, permissions: ['*:*:*'] }, expires_in: 300 });
const conflict = () =>
  HttpResponse.json({ code: 409, msg: 'internal', errorCode: 'COMMON.CONFLICT' }, { status: 409 });
const emptyPage = () => HttpResponse.json({ code: 200, msg: 'ok', rows: [], total: 0 });

it('R10 cancels an abandoned ledger query before accepting the member list', async () => {
  let release!: () => void;
  const held = new Promise<void>((done) => {
    release = done;
  });
  let started!: (signal: AbortSignal) => void;
  const pending = new Promise<AbortSignal>((done) => {
    started = done;
  });
  server.use(
    http.get('/api/auth/me', adminSession),
    http.get('/api/admin/members', emptyPage),
    http.get('/api/business/example', async ({ request }) => {
      started(request.signal);
      await held;
      return HttpResponse.json(
        { code: 403, msg: '', errorCode: 'AUTH.FORBIDDEN' },
        { status: 403 },
      );
    }),
  );
  await start('/app');
  expect(await screen.findByText('正在加载台账…')).toBeTruthy();
  const signal = await pending;
  await act(async () => {
    await runtime.router.navigate('/admin/members');
  });
  expect(await screen.findByText('暂无成员')).toBeTruthy();
  release();
  expect(signal.aborted).toBe(true);
  expect(runtime.errors.getSnapshot()).toBeUndefined();
});

it('rejects a reserved key locally, posts a hyphenated key and keeps the form on conflict', async () => {
  let submitted: unknown;
  server.use(
    http.get('/api/auth/me', adminSession),
    http.get('/api/admin/roles', emptyPage),
    http.get('/api/admin/permissions', () =>
      HttpResponse.json({
        code: 200,
        msg: 'ok',
        data: [{ code: 'business:example:query', label: '查看示例业务' }],
      }),
    ),
    http.post('/api/admin/roles', async ({ request }) => {
      submitted = await request.json();
      return conflict();
    }),
  );
  await start('/admin/roles');
  fireEvent.click(await screen.findByText('新建角色'));
  const name = await screen.findByLabelText('角色名称');
  const key = screen.getByLabelText('角色标识');
  fireEvent.change(name, { target: { value: '测试角色' } });
  fireEvent.change(key, { target: { value: 'member-manager' } });
  fireEvent.click(screen.getByText('创建角色'));
  expect(screen.getByText('该角色标识为内置角色保留。')).toBeTruthy();
  expect(submitted).toBeUndefined();
  fireEvent.change(key, { target: { value: 'tool-reader' } });
  fireEvent.click(screen.getByText('创建角色'));
  expect(await screen.findByText('该角色标识已存在，请更换标识。')).toBeTruthy();
  expect(submitted).toEqual({ name: '测试角色', key: 'tool-reader', permissions: [] });
  expect((key as HTMLInputElement).value).toBe('tool-reader');
});
it('requires an initial role, maps member conflicts and keeps credentials out of mutation cache', async () => {
  let submitted: string[] = [];
  server.use(
    http.get('/api/auth/me', adminSession),
    http.get('/api/admin/members', emptyPage),
    http.get('/api/admin/members/role-options', () =>
      HttpResponse.json({
        code: 200,
        msg: 'ok',
        rows: [{ id: 5, key: 'tool-reader', name: '查阅员' }],
        total: 1,
      }),
    ),
    http.post('/api/admin/members', async ({ request }) => {
      submitted = Object.keys((await request.json()) as object);
      return conflict();
    }),
  );
  await start('/admin/members');
  fireEvent.click(await screen.findByText('新建成员'));
  const option = await screen.findByText('查阅员');
  for (const [label, value] of [
    ['登录账号', 'reader'],
    ['显示名', '查阅员甲'],
    ['初始密码', 'sample-password'],
  ])
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.click(screen.getByText('创建成员'));
  expect(screen.getByText('请至少选择一个角色。')).toBeTruthy();
  expect(submitted).toEqual([]);
  fireEvent.click(option);
  fireEvent.click(screen.getByText('创建成员'));
  expect(await screen.findByText('该登录账号已存在，请更换账号。')).toBeTruthy();
  expect(submitted.sort()).toEqual(['display_name', 'password', 'role_ids', 'username']);
  expect(runtime.queryClient.getMutationCache().getAll()).toHaveLength(0);
});
