import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '@/modules/roles/RolesPage';
import '@/modules/members/MembersPage';
import { App } from '@/app/App';
import { createAppRuntime, type AppRuntime } from '@/bootstrap/create-app-runtime';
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
  vi.useRealTimers();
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

describe('session on activity UI integration', () => {
  it('A1 keeps workspace and cache intact across focus and management-to-business return without calling me', async () => {
    let meCalls = 0;
    let roleCalls = 0;
    server.use(
      http.get('/api/auth/me', () => {
        meCalls++;
        return HttpResponse.json({ user: adminUser, expires_in: 1800 });
      }),
      http.get('/api/business/example', () =>
        HttpResponse.json({
          code: 200,
          msg: 'ok',
          data: { items: [{ id: 1, title: '定位夹具', description: '一车间' }] },
        }),
      ),
      http.get('/api/admin/roles', () => {
        roleCalls++;
        return HttpResponse.json({
          code: 200,
          msg: 'ok',
          rows: [
            {
              id: 4,
              key: 'reader',
              name: '查阅员',
              read_only: false,
              permissions: ['business:example:query'],
            },
          ],
          total: 1,
        });
      }),
      http.get('/api/admin/permissions', () =>
        HttpResponse.json({
          code: 200,
          msg: 'ok',
          data: [
            { code: 'business:example:query', label: '查看示例业务' },
            { code: 'business:agent:use', label: '使用助手' },
          ],
        }),
      ),
    );

    await start('/admin/roles');
    expect(await screen.findByRole('heading', { name: '查阅员' })).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/使用助手/));
    expect(screen.getByText('有未保存的修改')).toBeTruthy();

    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(screen.queryByText('正在核验登录状态…')).toBeNull();
    expect(screen.queryByText('正在加载角色…')).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>(/使用助手/).checked).toBe(true);
    expect(meCalls).toBe(1);
    expect(roleCalls).toBe(1);

    // 取消修改后切回业务再回到角色页，不触发 me，保留已有缓存。
    fireEvent.click(screen.getByText('取消修改'));
    fireEvent.click(await screen.findByText('放弃修改'));
    await act(async () => {
      await runtime!.router.navigate('/app');
    });
    expect(await screen.findByText('定位夹具')).toBeTruthy();
    expect(meCalls).toBe(1);
    expect(runtime!.queryClient.getQueryData(['roles', 1])).toBeDefined();

    await act(async () => {
      await runtime!.router.navigate('/admin/roles');
    });
    expect(await screen.findByRole('heading', { name: '查阅员' })).toBeTruthy();
    expect(screen.queryByText('正在加载角色…')).toBeNull();
    expect(meCalls).toBe(1);
  });

  it('keeps role-options in MemberForm across focus without refetching and preserves gcTime 0 on close', async () => {
    let meCalls = 0;
    let optionCalls = 0;
    server.use(
      http.get('/api/auth/me', () => {
        meCalls++;
        return HttpResponse.json({ user: adminUser, expires_in: 1800 });
      }),
      http.get('/api/admin/members', () =>
        HttpResponse.json({ code: 200, msg: 'ok', rows: [], total: 0 }),
      ),
      http.get('/api/admin/members/role-options', () => {
        optionCalls++;
        return HttpResponse.json({
          code: 200,
          msg: 'ok',
          rows: [{ id: 5, key: 'tool-reader', name: '查阅员' }],
          total: 1,
        });
      }),
    );

    await start('/admin/members');
    fireEvent.click(await screen.findByText('新建成员'));
    const readerOption = await screen.findByLabelText(/查阅员/);
    fireEvent.click(readerOption);
    fireEvent.change(screen.getByLabelText('登录账号'), { target: { value: 'draft-user' } });

    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });

    expect(screen.getByLabelText<HTMLInputElement>(/查阅员/).checked).toBe(true);
    expect(screen.getByDisplayValue('draft-user')).toBeTruthy();
    expect(meCalls).toBe(1);
    expect(optionCalls).toBe(1);

    fireEvent.click(screen.getByText('取消'));
    fireEvent.click(await screen.findByText('放弃修改'));
    await vi.waitFor(() => {
      expect(runtime!.queryClient.getQueryData(['role-options'])).toBeUndefined();
    });
  });

  it('A2 waits for silent me before submitting RolesPage changes and blocks submission when access changes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let meCalls = 0;
    let putCalls = 0;
    let roleCalls = 0;
    let meGate: ReturnType<typeof deferred> | undefined;
    let currentUser = adminUser;
    const role = {
      id: 4,
      key: 'reader',
      name: '查阅员',
      read_only: false,
      permissions: ['business:example:query'],
    };

    server.use(
      http.get('/api/auth/me', async () => {
        meCalls++;
        if (meGate) await meGate.promise;
        return HttpResponse.json({ user: currentUser, expires_in: 1800 });
      }),
      http.get('/api/admin/roles', () => {
        roleCalls++;
        return HttpResponse.json({ code: 200, msg: 'ok', rows: [role], total: 1 });
      }),
      http.get('/api/admin/permissions', () =>
        HttpResponse.json({
          code: 200,
          msg: 'ok',
          data: [
            { code: 'business:example:query', label: '查看示例业务' },
            { code: 'business:agent:use', label: '使用助手' },
          ],
        }),
      ),
      http.put('/api/admin/roles/4/permissions', async ({ request }) => {
        putCalls++;
        const body = (await request.json()) as { permissions: string[] };
        role.permissions = body.permissions;
        return HttpResponse.json({ code: 200, msg: 'ok', data: role });
      }),
    );

    await start('/admin/roles');
    expect(await screen.findByRole('heading', { name: '查阅员' })).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/使用助手/));
    expect(screen.getByText('有未保存的修改')).toBeTruthy();

    // 正例：闲置 5 分钟后点击保存，静默 me 等待期间页面不遮挡且 PUT 未发出，同人同权后提交成功。
    const firstGate = deferred();
    meGate = firstGate;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
      fireEvent.click(screen.getByText('保存权限'));
    });

    expect(screen.queryByText('正在核验登录状态…')).toBeNull();
    expect(screen.getByRole('heading', { name: '查阅员' })).toBeTruthy();
    expect(meCalls).toBe(2);
    expect(putCalls).toBe(0);

    await act(async () => {
      firstGate.resolve();
      await firstGate.promise;
    });
    expect(await screen.findByText('已保存「查阅员」的权限')).toBeTruthy();
    expect(putCalls).toBe(1);
    expect(roleCalls).toBe(2); // 保存成功后 invalidateQueries(['roles']) 的正常刷新

    // 反例：再次编辑后闲置 5 分钟且服务端已撤销权限，点击保存绝不发出 PUT，并重置页面。
    fireEvent.click(screen.getByLabelText(/使用助手/));
    expect(screen.getByText('有未保存的修改')).toBeTruthy();
    const secondGate = deferred();
    meGate = secondGate;
    currentUser = { ...adminUser, permissions: ['business:example:query'] };

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
      fireEvent.click(screen.getByText('保存权限'));
    });
    expect(meCalls).toBe(3);
    expect(putCalls).toBe(1);

    await act(async () => {
      secondGate.resolve();
      await secondGate.promise;
    });
    expect(await screen.findByText(/无权访问「角色与权限」/)).toBeTruthy();
    expect(putCalls).toBe(1);
    expect(runtime!.queryClient.getQueryData(['roles', 1])).toBeUndefined();
  });

  it('does not flash old ledger rows when returning to business after server revocation', async () => {
    let revoked = false;
    const ledgerGate = deferred();
    let holdLedger = false;
    server.use(
      http.get('/api/auth/me', () =>
        HttpResponse.json({
          user: {
            ...adminUser,
            permissions: revoked ? ['system:role:list'] : ['*:*:*'],
          },
          expires_in: 1800,
        }),
      ),
      http.get('/api/business/example', async () => {
        if (holdLedger) await ledgerGate.promise;
        if (revoked) {
          return HttpResponse.json(
            { code: 403, msg: '', errorCode: 'AUTH.FORBIDDEN' },
            { status: 403 },
          );
        }
        return HttpResponse.json({
          code: 200,
          msg: 'ok',
          data: { items: [{ id: 1, title: '定位夹具', description: '一车间' }] },
        });
      }),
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
    await vi.waitFor(() => {
      expect(runtime!.queryClient.getQueryData(['business', 'example'])).toBeUndefined();
    });

    revoked = true;
    holdLedger = true;
    await act(async () => {
      await runtime!.router.navigate('/app');
    });
    expect(screen.queryByText('定位夹具')).toBeNull();

    await act(async () => {
      ledgerGate.resolve();
      await ledgerGate.promise;
    });
    expect(await screen.findByText('访问被拒绝')).toBeTruthy();
    expect(screen.queryByText('定位夹具')).toBeNull();
    expect(runtime!.permissions.can('business:example:query')).toBe(false);

    fireEvent.click(screen.getByText('重新加载'));
    expect(await screen.findByText('暂无业务访问权限')).toBeTruthy();
    expect(screen.queryByText('定位夹具')).toBeNull();
  });
});
