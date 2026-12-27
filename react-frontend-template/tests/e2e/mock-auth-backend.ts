import { expect, type Page } from '@playwright/test';
import type {
  Role,
  Member,
  RoleOption,
  CreateMember,
  CreateRole,
  Item,
} from '../../src/generated/api';

const grant = 'business:example:query';
const roleOption = ({ id, key, name }: Role): RoleOption => ({ id, key, name });
const authError = (status: number, code: string) => ({
  status,
  json: { error: { code, message: '', details: null } },
});
const failure = (status: number, errorCode: string) => ({
  status,
  json: { code: status, msg: '', errorCode },
});
const success = (data: unknown) => ({ json: { code: 200, msg: 'ok', data } });
export const testPassword = 'mock-only-entry';
export async function signIn(page: Page, username = 'operator', password = testPassword) {
  await page.getByLabel('账号', { exact: true }).fill(username);
  await page.getByLabel('密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
}
export async function installAuthApiMock(page: Page, signedIn = false) {
  const prefix = (process.env.PUBLIC_PATH ?? '/').replace(/\/?$/, '/') + 'api';
  const roles: Role[] = [
    { id: 1, name: '超级管理员', key: 'admin', permissions: ['*:*:*'], read_only: true },
    {
      id: 2,
      name: '成员管理员',
      key: 'member-manager',
      permissions: [
        'system:user:list',
        'system:user:add',
        'system:user:edit',
        'system:user:status',
      ],
      read_only: true,
    },
    {
      id: 3,
      name: '角色管理员',
      key: 'role-manager',
      permissions: ['system:role:list', 'system:role:add', 'system:role:edit'],
      read_only: true,
    },
    { id: 4, name: '工装查阅员', key: 'tool-viewer', permissions: [grant], read_only: false },
  ];
  const members: Member[] = [
    {
      id: 1,
      username: 'operator',
      display_name: '应用管理员',
      enabled: true,
      read_only: true,
      roles: [roleOption(roles[0])],
    },
    {
      id: 2,
      username: 'line01',
      display_name: '一线操作员',
      enabled: true,
      read_only: false,
      roles: [roleOption(roles[3])],
    },
    {
      id: 3,
      username: 'shift02',
      display_name: '二班班长',
      enabled: false,
      read_only: false,
      roles: [],
    },
  ];
  const items: Item[] = [
    { id: 1, title: '定位夹具', description: '总装一线 · 在用' },
    { id: 2, title: '扭矩校验台', description: '质检区 · 待校准' },
    { id: 3, title: '壳体压合治具', description: '装配二线 · 在用' },
  ];
  const state = {
    roles,
    members,
    items,
    failLogout: false,
    failMe: false,
    denied: false,
    expired: false,
    expires: 259200,
    meCalls: 0,
    ledgerCalls: 0,
  };
  await page.context().route(
    (url) => url.pathname.startsWith(prefix + '/'),
    async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const path = url.pathname.slice(prefix.length);
      const method = req.method();
      expect(await req.headerValue('authorization')).toBeNull();
      if (method !== 'GET') {
      expect(await req.headerValue('x-app-client')).toBe('browser');
      expect(await req.headerValue('origin')).toBe(url.origin);
    }
      const body = method === 'GET' || !req.postData() ? {} : req.postDataJSON();
      const cookie = (value: number, age: number) => ({
        'set-cookie':
          'mock_session=' + value + '; Path=' + prefix + '; HttpOnly; SameSite=Lax; Max-Age=' + age,
      });
      const session = (member: Member) => ({
        expires_in: state.expires,
        user: {
          id: member.id,
          username: member.username,
          display_name: member.display_name,
          roles: member.roles.map((r) => r.key),
          permissions: [
            ...new Set(
              roles
                .filter((r) => member.roles.some((m) => m.id === r.id))
                .flatMap((r) => r.permissions),
            ),
          ],
        },
      });
      if (path === '/auth/login' && method === 'POST') {
        expect(Object.keys(body).sort()).toEqual(['password', 'username']);
        const member = members.find((m) => m.username === body.username && m.enabled);
        if (!member || body.password !== testPassword)
          return route.fulfill(authError(401, 'invalid_credentials'));
        state.expired = false;
        return route.fulfill({ json: session(member), headers: cookie(member.id, state.expires) });
      }
      const id = Number((await req.headerValue('cookie'))?.match(/mock_session=(\d+)/)?.[1]);
      const user = members.find((m) => m.id === id && m.enabled);
      if (path === '/auth/me') {
        state.meCalls++;
        if (state.failMe) return route.fulfill(authError(500, 'internal_error'));
        return route.fulfill(
          user && !state.expired ? { json: session(user) } : authError(401, 'unauthenticated'),
        );
      }
      if (path === '/auth/logout' && method === 'POST') {
        if (state.failLogout) return route.fulfill(authError(500, 'internal_error'));
        return route.fulfill({ status: 204, headers: cookie(0, 0) });
      }
      if (!user || state.expired) return route.fulfill(failure(401, 'AUTH.UNAUTHORIZED'));
      const grants = session(user).user.permissions;
      const admin = grants.includes('*:*:*');
      const can = (code: string) => admin || grants.includes(code);
      const forbidden = () => route.fulfill(failure(403, 'AUTH.FORBIDDEN'));
      if (path === '/business/example') {
        state.ledgerCalls++;
        if (!can(grant) || state.denied) return forbidden();
        return route.fulfill(success({ items }));
      }
      const paged = (values: unknown[]) => {
        const pageNum = Number(url.searchParams.get('pageNum')),
          size = Number(url.searchParams.get('pageSize'));
        expect(pageNum).toBeGreaterThan(0);
        expect(size).toBeGreaterThan(0);
        expect(size).toBeLessThanOrEqual(100);
        return route.fulfill({
          json: {
            code: 200,
            msg: 'ok',
            rows: values.slice((pageNum - 1) * size, pageNum * size),
            total: values.length,
          },
        });
      };
      const conflict = () => route.fulfill(failure(409, 'COMMON.CONFLICT'));
      if (path === '/admin/roles' && method === 'GET')
        return can('system:role:list') ? paged(roles) : forbidden();
      if (path === '/admin/permissions')
        return can('system:role:list')
          ? route.fulfill(success([{ code: grant, label: '查看示例业务' }]))
          : forbidden();
      if (path === '/admin/roles' && method === 'POST' && can('system:role:add')) {
        const { name, key, permissions } = body as CreateRole;
        if (roles.some((r) => r.key === key)) return conflict();
        const role = { id: roles.length + 1, name, key, permissions, read_only: false };
        roles.push(role);
        return route.fulfill(success(role));
      }
      const role = roles.find((r) => path === '/admin/roles/' + r.id + '/permissions');
      if (role && !role.read_only && method === 'PUT' && can('system:role:edit')) {
        role.permissions = body.permissions;
        return route.fulfill(success(role));
      }
      if (path === '/admin/members' && method === 'GET')
        return can('system:user:list') ? paged(members) : forbidden();
      if (path === '/admin/members/role-options')
        return can('system:user:list')
          ? paged(roles.filter((r) => r.id !== 1 && (admin || !r.read_only)).map(roleOption))
          : forbidden();
      const selected = roles.filter((r) => body.role_ids?.includes(r.id)).map(roleOption);
      if (path === '/admin/members' && method === 'POST' && can('system:user:add')) {
        const { username, display_name } = body as CreateMember;
        if (members.some((m) => m.username === username)) return conflict();
        const member = {
          id: members.length + 1,
          username,
          display_name,
          roles: selected,
          enabled: true,
          read_only: false,
        };
        members.push(member);
        return route.fulfill(success(member));
      }
      const member = members.find((m) => path.startsWith('/admin/members/' + m.id + '/'));
      if (member && member.id !== id && !member.read_only && method === 'PUT') {
        if (path.endsWith('/roles') && can('system:user:edit')) member.roles = selected;
        else if (path.endsWith('/status') && can('system:user:status'))
          member.enabled = body.enabled;
        else return forbidden();
        return route.fulfill(success(member));
      }
      return forbidden();
    },
  );
  if (signedIn)
    await page
      .context()
      .addCookies([
        {
          name: 'mock_session',
          value: '1',
          domain: '127.0.0.1',
          path: prefix,
          httpOnly: true,
          sameSite: 'Lax',
          expires: Math.floor(Date.now() / 1000) + state.expires,
        },
      ]);
  return state;
}
