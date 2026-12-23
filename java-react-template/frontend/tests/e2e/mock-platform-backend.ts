import type { Page, Route } from '@playwright/test';

const ok = (extra: Record<string, unknown> = {}) => ({ code: 200, msg: '操作成功', ...extra });

const routers = [
  ['users', 'system/user/index', '用户管理'],
  ['roles', 'system/role/index', '角色管理'],
  ['menus', 'system/menu/index', '菜单管理'],
  ['departments', 'system/dept/index', '部门管理'],
  ['dictionaries', 'system/dict/index', '字典管理'],
  ['configs', 'system/config/index', '参数设置'],
  ['operation-logs', 'monitor/operlog/index', '操作日志'],
  ['login-logs', 'monitor/logininfor/index', '登录日志'],
].map(([path, component, title]) => ({
  path,
  component,
  hidden: false,
  meta: { title, noCache: false },
}));

const role = {
  roleId: 1,
  roleName: '超级管理员',
  roleKey: 'admin',
  roleSort: 1,
  dataScope: '1',
  status: '0',
  remark: '内置超级管理员',
};

export async function installPlatformApiMock(page: Page, publicPath = '/') {
  const apiBase = `${publicPath}api`;
  await page.route((url) => url.pathname === apiBase || url.pathname.startsWith(`${apiBase}/`), async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.slice(apiBase.length);
    let body: unknown;

    if (path === '/captchaImage') body = ok({ captchaEnabled: false });
    else if (path === '/login') body = ok({ token: 'e2e-token' });
    else if (path === '/logout') body = ok();
    else if (path === '/getInfo') {
      body = ok({
        user: {
          userId: 1,
          userName: 'admin',
          nickName: '系统管理员',
          deptId: 100,
          dept: { deptName: '平台管理部' },
        },
        roles: ['admin'],
        permissions: ['*:*:*'],
        isDefaultModifyPwd: false,
        isPasswordExpired: false,
      });
    } else if (path === '/getRouters') body = ok({ data: routers });
    else if (path === '/system/user/list') {
      body = ok({
        total: 1,
        rows: [{
          userId: 1,
          deptId: 100,
          userName: 'admin',
          nickName: '系统管理员',
          email: '',
          phonenumber: '',
          status: '0',
          createTime: '2026-08-31 12:00:00',
          updateTime: '2026-08-31 12:00:00',
          dept: { deptName: '平台管理部' },
          roles: [role],
        }],
      });
    } else if (path === '/system/role/list') body = ok({ total: 1, rows: [role] });
    else if (path === '/system/dept/list') {
      body = ok({ data: [{ deptId: 100, parentId: 0, deptName: '平台管理部', orderNum: 1, status: '0' }] });
    } else if (path === '/system/menu/list') {
      body = ok({ data: [{
        menuId: 1,
        parentId: 0,
        menuName: '系统管理',
        orderNum: 1,
        path: 'system',
        component: null,
        isFrame: 1,
        isCache: 0,
        menuType: 'M',
        visible: '0',
        status: '0',
        perms: null,
        icon: 'system',
      }] });
    } else if (path === '/system/dict/type/list') {
      body = ok({ total: 1, rows: [{ dictId: 1, dictName: '用户性别', dictType: 'sys_user_sex', status: '0', remark: '用户性别' }] });
    } else if (path === '/system/dict/type/1') {
      body = ok({ data: { dictId: 1, dictName: '用户性别', dictType: 'sys_user_sex', status: '0' } });
    } else if (path === '/system/dict/type/optionselect') {
      body = ok({ data: [{ dictId: 1, dictName: '用户性别', dictType: 'sys_user_sex', status: '0' }] });
    } else if (path === '/system/config/list') {
      body = ok({ total: 1, rows: [{ configId: 1, configName: '账号初始密码修改提醒', configKey: 'sys.account.initPasswordModify', configValue: 'true', configType: 'Y' }] });
    } else if (path === '/system/dict/data/list') {
      body = ok({ total: 1, rows: [{ dictCode: 1, dictSort: 1, dictLabel: '男', dictValue: '0', dictType: 'sys_user_sex', isDefault: 'Y', status: '0' }] });
    } else if (path === '/monitor/operlog/list') {
      body = ok({ total: 1, rows: [{
        operId: 1,
        title: '用户管理',
        businessType: 1,
        method: 'SysUserController.add()',
        requestMethod: 'POST',
        operatorType: 1,
        operName: 'admin',
        deptName: '平台管理部',
        operUrl: '/api/system/user',
        operIp: '127.0.0.1',
        operLocation: '内网IP',
        status: 0,
        operTime: '2026-08-31 12:00:00',
        costTime: 8,
      }] });
    } else if (path === '/monitor/logininfor/list') {
      body = ok({ total: 1, rows: [{
        infoId: 1,
        userName: 'admin',
        ipaddr: '127.0.0.1',
        loginLocation: '内网IP',
        browser: 'Chromium',
        os: 'Windows',
        status: '0',
        msg: '登录成功',
        loginTime: '2026-08-31 12:00:00',
      }] });
    } else {
      return fulfillJson(route, { code: 404, msg: `E2E mock has no handler for ${request.method()} ${path}` }, 404);
    }

    await fulfillJson(route, body);
  });
}

export async function loginAsAdmin(page: Page, publicPath = '/') {
  await page.goto(`${publicPath}login`);
  await page.getByRole('textbox', { name: '账号' }).fill('admin');
  await page.getByRole('textbox', { name: '密码' }).fill('Admin123!');
  await page.getByRole('button', { name: /登\s*录/ }).click();
  await page.waitForURL('**/app/system/users');
}

async function fulfillJson(route: Route, body: unknown, status = 200) {
  await route.fulfill({ status, contentType: 'application/json; charset=utf-8', body: JSON.stringify(body) });
}
