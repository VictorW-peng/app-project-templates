import { z } from 'zod';

import type { HttpClient } from '../../../shared/api/http-client';
import {
  parseApiData,
  parseApiEnvelope,
  parseApiRows,
  toQueryString,
} from '../../../shared/api/platform-client';

const rawRoleSchema = z
  .object({
    roleId: z.number(),
    roleName: z.string(),
    roleKey: z.string(),
    roleSort: z.number(),
    dataScope: z.string(),
    status: z.string(),
    remark: z.string().nullable().optional(),
    createTime: z.string().nullable().optional(),
  })
  .passthrough();

const rawUserSchema = z
  .object({
    userId: z.number(),
    deptId: z.number().nullable().optional(),
    userName: z.string(),
    nickName: z.string(),
    email: z.string().nullable().optional(),
    phonenumber: z.string().nullable().optional(),
    status: z.string(),
    createTime: z.string().nullable().optional(),
    updateTime: z.string().nullable().optional(),
    dept: z.object({ deptName: z.string().nullable().optional() }).nullable().optional(),
    roles: z.array(rawRoleSchema).optional(),
  })
  .passthrough();

const rawDepartmentSchema = z
  .object({
    deptId: z.number(),
    parentId: z.number(),
    deptName: z.string(),
    orderNum: z.number(),
    leader: z.string().nullable().optional(),
    phone: z.string().nullable().optional(),
    email: z.string().nullable().optional(),
    status: z.string(),
    createTime: z.string().nullable().optional(),
  })
  .passthrough();

const rawMenuSchema = z
  .object({
    menuId: z.number(),
    parentId: z.number(),
    menuName: z.string(),
    orderNum: z.number(),
    path: z.string().nullable().optional(),
    component: z.string().nullable().optional(),
    query: z.string().nullable().optional(),
    routeName: z.string().nullable().optional(),
    isFrame: z.coerce.number(),
    isCache: z.coerce.number(),
    menuType: z.string(),
    visible: z.string(),
    status: z.string(),
    perms: z.string().nullable().optional(),
    icon: z.string().nullable().optional(),
    remark: z.string().nullable().optional(),
    createTime: z.string().nullable().optional(),
  })
  .passthrough();

export type DepartmentTreeNode = { id: number; label: string; children?: DepartmentTreeNode[] };
const departmentTreeNodeSchema: z.ZodType<DepartmentTreeNode> = z.lazy(() =>
  z.object({
    id: z.number(),
    label: z.string(),
    children: z.array(departmentTreeNodeSchema).optional(),
  }).passthrough(),
);

export type UserItem = {
  id: number;
  username: string;
  display_name: string;
  email: string | null;
  phone: string | null;
  status: number;
  dept_id: number | null;
  dept_name: string | null;
  roles: string[];
  role_ids: number[];
  created_at: string;
  updated_at: string;
};

export type RoleItem = {
  id: number;
  role_key: string;
  role_name: string;
  role_sort: number;
  status: number;
  data_scope?: string;
  remark: string | null;
  menu_ids: number[];
};

export type DepartmentItem = {
  id: number;
  parent_id: number;
  dept_name: string;
  order_num: number;
  leader?: string;
  phone?: string;
  email?: string;
  status: number;
  created_at: string;
  children: DepartmentItem[];
};

export type MenuItem = {
  id: number;
  parent_id: number;
  menu_name: string;
  menu_type: string;
  path: string | null;
  component: string | null;
  query: string | null;
  route_name: string | null;
  is_frame: number;
  is_cache: number;
  permission: string | null;
  icon: string | null;
  order_num: number;
  visible: number;
  status: number;
  remark: string | null;
  created_at: string;
  children: MenuItem[];
};

export type UserDraft = {
  username: string;
  password: string;
  display_name: string;
  email?: string | null;
  phone?: string | null;
  dept_id?: number | null;
  role_ids?: number[];
};

export type UserPatch = Omit<Partial<UserDraft>, 'username' | 'password'> & { status?: number };

export type RoleDraft = {
  role_key: string;
  role_name: string;
  role_sort?: number;
  data_scope: string;
  status?: number;
  remark?: string | null;
  menu_ids?: number[];
};

export type RolePatch = Partial<RoleDraft> & { status?: number };

export type DepartmentDraft = {
  parent_id: number;
  dept_name: string;
  order_num: number;
  leader?: string;
  phone?: string;
  email?: string;
  status: number;
};

export type DepartmentPatch = Partial<DepartmentDraft>;

export type MenuDraft = {
  parent_id: number;
  menu_name: string;
  menu_type: string;
  path?: string;
  component?: string;
  query?: string;
  route_name?: string;
  is_frame?: number;
  is_cache?: number;
  permission?: string;
  icon?: string;
  order_num: number;
  visible: number;
  status?: number;
  remark?: string;
};

export type MenuPatch = Partial<MenuDraft>;

export type PageResult<T> = { items: T[]; page: number; page_size: number; total: number };

export type SystemApi = ReturnType<typeof createSystemApi>;

export function createSystemApi(client: HttpClient) {
  return {
    async listUsers(query: {
      page?: number;
      page_size?: number;
      username?: string;
      phonenumber?: string;
      status?: number;
      dept_id?: number;
    } = {}): Promise<PageResult<UserItem>> {
      const page = query.page ?? 1;
      const pageSize = query.page_size ?? 20;
      const response = await client.get(`/system/user/list?${toQueryString({
        pageNum: page,
        pageSize,
        userName: query.username,
        phonenumber: query.phonenumber,
        status: toApiStatus(query.status),
        deptId: query.dept_id,
      })}`);
      const result = parseApiRows(response, rawUserSchema);
      return { items: result.rows.map((user) => mapUser(user)), page, page_size: pageSize, total: result.total };
    },

    async getUser(userId: number): Promise<UserItem> {
      const envelope = parseApiEnvelope(await client.get(`/system/user/${userId}`));
      const user = rawUserSchema.parse(envelope.data);
      const roleIds = z.array(z.number()).catch([]).parse(envelope.roleIds);
      return mapUser({ ...user, roles: user.roles ?? [] }, roleIds);
    },

    async createUser(body: UserDraft): Promise<void> {
      parseApiEnvelope(await client.post('/system/user', {
        userName: body.username,
        password: body.password,
        nickName: body.display_name,
        email: body.email ?? '',
        phonenumber: body.phone ?? '',
        deptId: body.dept_id,
        roleIds: body.role_ids ?? [],
        postIds: [],
        status: '0',
      }));
    },

    async updateUser(userId: number, body: UserPatch): Promise<void> {
      parseApiEnvelope(await client.put('/system/user', {
        userId,
        nickName: body.display_name,
        email: body.email ?? '',
        phonenumber: body.phone ?? '',
        deptId: body.dept_id,
        roleIds: body.role_ids ?? [],
        postIds: [],
        status: toApiStatus(body.status),
      }));
    },

    async changeUserStatus(userId: number, status: number): Promise<void> {
      parseApiEnvelope(await client.put('/system/user/changeStatus', {
        userId,
        status: toApiStatus(status),
      }));
    },

    async deleteUser(userId: number): Promise<void> {
      parseApiEnvelope(await client.delete(`/system/user/${userId}`));
    },

    async deleteUsers(userIds: number[]): Promise<void> {
      parseApiEnvelope(await client.delete(`/system/user/${userIds.join(',')}`));
    },

    async resetUserPassword(userId: number, body: { password: string }): Promise<void> {
      parseApiEnvelope(await client.put('/system/user/resetPwd', { userId, password: body.password }));
    },

    async exportUsers(query: { username?: string; phonenumber?: string; status?: number; dept_id?: number } = {}) {
      return client.download(`/system/user/export?${toQueryString({
        userName: query.username,
        phonenumber: query.phonenumber,
        status: toApiStatus(query.status),
        deptId: query.dept_id,
      })}`, { method: 'POST' });
    },

    async importUsers(file: File, updateSupport = false): Promise<void> {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('updateSupport', String(updateSupport));
      parseApiEnvelope(await client.postForm('/system/user/importData', formData));
    },

    async downloadUserImportTemplate() {
      return client.download('/system/user/importTemplate', { method: 'POST' });
    },

    async listRoles(query: {
      page?: number;
      page_size?: number;
      role_name?: string;
      role_key?: string;
      status?: number;
    } = {}): Promise<PageResult<RoleItem>> {
      const page = query.page ?? 1;
      const pageSize = query.page_size ?? 20;
      const response = await client.get(`/system/role/list?${toQueryString({
        pageNum: page,
        pageSize,
        roleName: query.role_name,
        roleKey: query.role_key,
        status: toApiStatus(query.status),
      })}`);
      const result = parseApiRows(response, rawRoleSchema);
      return { items: result.rows.map((role) => mapRole(role, [])), page, page_size: pageSize, total: result.total };
    },

    async getRole(roleId: number): Promise<RoleItem> {
      const [roleEnvelope, treeEnvelope] = await Promise.all([
        client.get(`/system/role/${roleId}`),
        client.get(`/system/menu/roleMenuTreeselect/${roleId}`),
      ]);
      const role = parseApiData(roleEnvelope, rawRoleSchema);
      const tree = parseApiEnvelope(treeEnvelope);
      const checkedKeys = z.array(z.number()).catch([]).parse(tree.checkedKeys);
      return mapRole(role, checkedKeys);
    },

    async createRole(body: RoleDraft): Promise<void> {
      parseApiEnvelope(await client.post('/system/role', mapRoleBody(body)));
    },

    async updateRole(roleId: number, body: RolePatch): Promise<void> {
      parseApiEnvelope(await client.put('/system/role', { roleId, ...mapRoleBody(body) }));
    },

    async changeRoleStatus(roleId: number, status: number): Promise<void> {
      parseApiEnvelope(await client.put('/system/role/changeStatus', {
        roleId,
        status: toApiStatus(status),
      }));
    },

    async deleteRole(roleId: number): Promise<void> {
      parseApiEnvelope(await client.delete(`/system/role/${roleId}`));
    },

    async deleteRoles(roleIds: number[]): Promise<void> {
      parseApiEnvelope(await client.delete(`/system/role/${roleIds.join(',')}`));
    },

    async exportRoles(query: { role_name?: string; role_key?: string; status?: number } = {}) {
      return client.download(`/system/role/export?${toQueryString({
        roleName: query.role_name,
        roleKey: query.role_key,
        status: toApiStatus(query.status),
      })}`, { method: 'POST' });
    },

    async getRoleDataScope(roleId: number): Promise<{ checkedKeys: number[]; departments: DepartmentTreeNode[] }> {
      const envelope = parseApiEnvelope(await client.get(`/system/role/deptTree/${roleId}`));
      return {
        checkedKeys: z.array(z.number()).catch([]).parse(envelope.checkedKeys),
        departments: z.array(departmentTreeNodeSchema).parse(envelope.depts),
      };
    },

    async updateRoleDataScope(roleId: number, dataScope: string, deptIds: number[]): Promise<void> {
      parseApiEnvelope(await client.put('/system/role/dataScope', {
        roleId,
        dataScope,
        deptIds,
        deptCheckStrictly: true,
      }));
    },

    async listAllocatedRoleUsers(roleId: number, query: {
      page?: number;
      page_size?: number;
      username?: string;
      phonenumber?: string;
    } = {}): Promise<PageResult<UserItem>> {
      const page = query.page ?? 1;
      const pageSize = query.page_size ?? 20;
      const response = await client.get(`/system/role/authUser/allocatedList?${toQueryString({
        pageNum: page,
        pageSize,
        roleId,
        userName: query.username,
        phonenumber: query.phonenumber,
      })}`);
      const result = parseApiRows(response, rawUserSchema);
      return { items: result.rows.map((user) => mapUser(user)), page, page_size: pageSize, total: result.total };
    },

    async listUnallocatedRoleUsers(roleId: number, query: {
      page?: number;
      page_size?: number;
      username?: string;
      phonenumber?: string;
    } = {}): Promise<PageResult<UserItem>> {
      const page = query.page ?? 1;
      const pageSize = query.page_size ?? 20;
      const response = await client.get(`/system/role/authUser/unallocatedList?${toQueryString({
        pageNum: page,
        pageSize,
        roleId,
        userName: query.username,
        phonenumber: query.phonenumber,
      })}`);
      const result = parseApiRows(response, rawUserSchema);
      return { items: result.rows.map((user) => mapUser(user)), page, page_size: pageSize, total: result.total };
    },

    async assignRoleUsers(roleId: number, userIds: number[]): Promise<void> {
      parseApiEnvelope(await client.put(`/system/role/authUser/selectAll?${toQueryString({ roleId, userIds })}`));
    },

    async cancelRoleUser(roleId: number, userId: number): Promise<void> {
      parseApiEnvelope(await client.put('/system/role/authUser/cancel', { roleId, userId }));
    },

    async cancelRoleUsers(roleId: number, userIds: number[]): Promise<void> {
      parseApiEnvelope(await client.put(`/system/role/authUser/cancelAll?${toQueryString({ roleId, userIds })}`));
    },

    async listDepartments(query: { dept_name?: string; status?: number } = {}): Promise<DepartmentItem[]> {
      const rows = parseApiData(
        await client.get(`/system/dept/list?${toQueryString({
          deptName: query.dept_name,
          status: toApiStatus(query.status),
        })}`),
        z.array(rawDepartmentSchema),
      );
      return buildDepartmentTree(rows.map(mapDepartment));
    },

    async listDepartmentsExcludeChild(deptId: number): Promise<DepartmentItem[]> {
      const rows = parseApiData(await client.get(`/system/dept/list/exclude/${deptId}`), z.array(rawDepartmentSchema));
      return buildDepartmentTree(rows.map(mapDepartment));
    },

    async getDepartment(deptId: number): Promise<DepartmentItem> {
      return mapDepartment(parseApiData(await client.get(`/system/dept/${deptId}`), rawDepartmentSchema));
    },

    async createDepartment(body: DepartmentDraft): Promise<void> {
      parseApiEnvelope(await client.post('/system/dept', mapDepartmentBody(body)));
    },

    async updateDepartment(deptId: number, body: DepartmentPatch): Promise<void> {
      parseApiEnvelope(await client.put('/system/dept', { deptId, ...mapDepartmentBody(body) }));
    },

    async deleteDepartment(deptId: number): Promise<void> {
      parseApiEnvelope(await client.delete(`/system/dept/${deptId}`));
    },

    async listMenus(query: { menu_name?: string; status?: number } = {}): Promise<MenuItem[]> {
      const rows = parseApiData(
        await client.get(`/system/menu/list?${toQueryString({
          menuName: query.menu_name,
          status: toApiStatus(query.status),
        })}`),
        z.array(rawMenuSchema),
      );
      return buildMenuTree(rows.map(mapMenu));
    },

    async getMenu(menuId: number): Promise<MenuItem> {
      return mapMenu(parseApiData(await client.get(`/system/menu/${menuId}`), rawMenuSchema));
    },

    async createMenu(body: MenuDraft): Promise<void> {
      parseApiEnvelope(await client.post('/system/menu', mapMenuBody(body)));
    },

    async updateMenu(menuId: number, body: MenuPatch): Promise<void> {
      parseApiEnvelope(await client.put('/system/menu', { menuId, ...mapMenuBody(body) }));
    },

    async deleteMenu(menuId: number): Promise<void> {
      parseApiEnvelope(await client.delete(`/system/menu/${menuId}`));
    },
  };
}

function mapUser(raw: z.infer<typeof rawUserSchema>, explicitRoleIds?: number[]): UserItem {
  const roles = raw.roles ?? [];
  return {
    id: raw.userId,
    username: raw.userName,
    display_name: raw.nickName,
    email: raw.email || null,
    phone: raw.phonenumber || null,
    status: fromApiStatus(raw.status),
    dept_id: raw.deptId ?? null,
    dept_name: raw.dept?.deptName || null,
    roles: roles.map((role) => role.roleName),
    role_ids: explicitRoleIds ?? roles.map((role) => role.roleId),
    created_at: raw.createTime ?? '',
    updated_at: raw.updateTime ?? raw.createTime ?? '',
  };
}

function mapRole(raw: z.infer<typeof rawRoleSchema>, menuIds: number[]): RoleItem {
  return {
    id: raw.roleId,
    role_key: raw.roleKey,
    role_name: raw.roleName,
    role_sort: raw.roleSort,
    status: fromApiStatus(raw.status),
    data_scope: raw.dataScope,
    remark: raw.remark ?? null,
    menu_ids: menuIds,
  };
}

function mapDepartment(raw: z.infer<typeof rawDepartmentSchema>): DepartmentItem {
  return {
    id: raw.deptId,
    parent_id: raw.parentId,
    dept_name: raw.deptName,
    order_num: raw.orderNum,
    leader: raw.leader || undefined,
    phone: raw.phone || undefined,
    email: raw.email || undefined,
    status: fromApiStatus(raw.status),
    created_at: raw.createTime ?? '',
    children: [],
  };
}

function mapMenu(raw: z.infer<typeof rawMenuSchema>): MenuItem {
  return {
    id: raw.menuId,
    parent_id: raw.parentId,
    menu_name: raw.menuName,
    menu_type: raw.menuType,
    path: raw.path || null,
    component: raw.component || null,
    query: raw.query || null,
    route_name: raw.routeName || null,
    is_frame: raw.isFrame,
    is_cache: raw.isCache,
    permission: raw.perms || null,
    icon: raw.icon || null,
    order_num: raw.orderNum,
    visible: raw.visible === '0' ? 1 : 0,
    status: fromApiStatus(raw.status),
    remark: raw.remark ?? null,
    created_at: raw.createTime ?? '',
    children: [],
  };
}

function mapRoleBody(body: RolePatch) {
  return {
    roleName: body.role_name,
    roleKey: body.role_key,
    roleSort: body.role_sort ?? 1,
    dataScope: body.data_scope ?? '1',
    menuIds: body.menu_ids ?? [],
    menuCheckStrictly: true,
    deptCheckStrictly: true,
    status: toApiStatus(body.status ?? 1),
    remark: body.remark ?? '',
  };
}

function mapDepartmentBody(body: DepartmentPatch) {
  return {
    parentId: body.parent_id,
    deptName: body.dept_name,
    orderNum: body.order_num,
    leader: body.leader ?? '',
    phone: body.phone ?? '',
    email: body.email ?? '',
    status: toApiStatus(body.status ?? 1),
  };
}

function mapMenuBody(body: MenuPatch) {
  return {
    parentId: body.parent_id,
    menuName: body.menu_name,
    orderNum: body.order_num,
    path: body.path ?? '',
    component: body.component ?? '',
    query: body.query ?? '',
    routeName: body.route_name ?? '',
    isFrame: body.is_frame ?? 1,
    isCache: body.is_cache ?? 0,
    menuType: body.menu_type,
    visible: body.visible === 0 ? '1' : '0',
    status: toApiStatus(body.status ?? 1),
    perms: body.permission ?? '',
    icon: body.icon ?? '#',
    remark: body.remark ?? '',
  };
}

function buildDepartmentTree(items: DepartmentItem[]): DepartmentItem[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const roots: DepartmentItem[] = [];
  for (const item of items.sort((a, b) => a.order_num - b.order_num || a.id - b.id)) {
    const parent = byId.get(item.parent_id);
    if (parent) parent.children.push(item);
    else roots.push(item);
  }
  return roots;
}

function buildMenuTree(items: MenuItem[]): MenuItem[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const roots: MenuItem[] = [];
  for (const item of items.sort((a, b) => a.order_num - b.order_num || a.id - b.id)) {
    const parent = byId.get(item.parent_id);
    if (parent) parent.children.push(item);
    else roots.push(item);
  }
  return roots;
}

function fromApiStatus(value: string): number {
  return value === '0' ? 1 : 0;
}

function toApiStatus(value: number | undefined): string | undefined {
  if (value === undefined) return undefined;
  return value === 1 ? '0' : '1';
}
