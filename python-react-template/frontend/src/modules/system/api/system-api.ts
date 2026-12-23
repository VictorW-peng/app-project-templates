import { z } from 'zod';

import type {
  AuthSessionResponse,
  CreateRoleApiSystemRolesPostData,
  CreateUserApiSystemUsersPostData,
  DepartmentItem,
  DeleteRoleApiSystemRolesRoleIdDeleteData,
  DeleteUserApiSystemUsersUserIdDeleteData,
  LoginResponse,
  ListRolesApiSystemRolesGetData,
  ListUsersApiSystemUsersGetData,
  MenuItem,
  PageResponseRoleItem,
  PageResponseUserItem,
  RoleCreateRequest,
  RoleItem,
  RoleUpdateRequest,
  ResetPasswordRequest,
  UpdateRoleApiSystemRolesRoleIdPatchData,
  UpdateUserApiSystemUsersUserIdPatchData,
  UserCreateRequest,
  UserItem,
  UserUpdateRequest,
} from '../../../generated/api/types.gen';
import type { HttpClient } from '../../../shared/api/http-client';

type UserListQuery = NonNullable<ListUsersApiSystemUsersGetData['query']>;
type RoleListQuery = NonNullable<ListRolesApiSystemRolesGetData['query']>;

const permissionUserSchema = z.object({
  id: z.number(),
  username: z.string(),
  display_name: z.string(),
  status: z.number(),
  dept_id: z.number().nullable(),
  dept_name: z.string().nullable(),
  roles: z.array(z.string()),
  permissions: z.array(z.string()),
});

const loginResponseSchema = z.object({
  access_token: z.string().min(1),
  token_type: z.string().min(1),
  expires_in: z.number().int().positive(),
  user: permissionUserSchema,
});

const sessionResponseSchema = z.object({ user: permissionUserSchema });

const userItemSchema = z.object({
  id: z.number(),
  username: z.string(),
  display_name: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  status: z.number(),
  dept_id: z.number().nullable(),
  dept_name: z.string().nullable(),
  roles: z.array(z.string()),
  role_ids: z.array(z.number()),
  created_at: z.string(),
  updated_at: z.string(),
});

const userPageSchema = z.object({
  items: z.array(userItemSchema),
  page: z.number(),
  page_size: z.number(),
  total: z.number(),
});

const roleItemSchema = z.object({
  id: z.number(),
  role_key: z.string(),
  role_name: z.string(),
  status: z.number(),
  data_scope: z.string(),
  remark: z.string().nullable(),
  menu_ids: z.array(z.number()),
});

const rolePageSchema = z.object({
  items: z.array(roleItemSchema),
  page: z.number(),
  page_size: z.number(),
  total: z.number(),
});

const departmentSchema: z.ZodType<DepartmentItem> = z.lazy(() =>
  z.object({
    id: z.number(),
    parent_id: z.number(),
    dept_name: z.string(),
    order_num: z.number(),
    status: z.number(),
    children: z.array(departmentSchema),
  }),
);

const menuSchema: z.ZodType<MenuItem> = z.lazy(() =>
  z.object({
    id: z.number(),
    parent_id: z.number(),
    menu_name: z.string(),
    menu_type: z.string(),
    path: z.string().nullable(),
    component: z.string().nullable(),
    permission: z.string().nullable(),
    icon: z.string().nullable(),
    order_num: z.number(),
    visible: z.number(),
    children: z.array(menuSchema),
  }),
);

export type SystemApi = ReturnType<typeof createSystemApi>;

export type DepartmentDraft = { parent_id: number; dept_name: string; order_num: number; status: number };
export type DepartmentPatch = Partial<DepartmentDraft>;
export type MenuDraft = { parent_id: number; menu_name: string; menu_type: string; path?: string; component?: string; permission?: string; icon?: string; order_num: number; visible: number };
export type MenuPatch = Partial<MenuDraft>;

export function createSystemApi(client: HttpClient) {
  return {
    async login(body: { username: string; password: string }): Promise<LoginResponse> {
      return loginResponseSchema.parse(await client.post('/auth/login', body));
    },
    async currentUser(): Promise<AuthSessionResponse> {
      return sessionResponseSchema.parse(await client.get('/auth/me'));
    },
    async logout(): Promise<void> {
      await client.post('/auth/logout');
    },
    async listUsers(query: UserListQuery = {}): Promise<PageResponseUserItem> {
      return userPageSchema.parse(await client.get(`/system/users?${toQuery(query)}`));
    },
    async createUser(body: CreateUserApiSystemUsersPostData['body']): Promise<UserItem> {
      return userItemSchema.parse(await client.post('/system/users', body));
    },
    async updateUser(userId: number, body: UpdateUserApiSystemUsersUserIdPatchData['body']): Promise<UserItem> {
      return userItemSchema.parse(await client.patch(`/system/users/${userId}`, body));
    },
    async deleteUser(userId: DeleteUserApiSystemUsersUserIdDeleteData['path']['user_id']): Promise<void> {
      await client.delete(`/system/users/${userId}`);
    },
    async resetUserPassword(userId: number, body: ResetPasswordRequest): Promise<void> {
      await client.post(`/system/users/${userId}/password`, body);
    },
    async listRoles(query: RoleListQuery = {}): Promise<PageResponseRoleItem> {
      return rolePageSchema.parse(await client.get(`/system/roles?${toQuery(query)}`));
    },
    async createRole(body: CreateRoleApiSystemRolesPostData['body']): Promise<RoleItem> {
      return roleItemSchema.parse(await client.post('/system/roles', body));
    },
    async updateRole(roleId: UpdateRoleApiSystemRolesRoleIdPatchData['path']['role_id'], body: UpdateRoleApiSystemRolesRoleIdPatchData['body']): Promise<RoleItem> {
      return roleItemSchema.parse(await client.patch(`/system/roles/${roleId}`, body));
    },
    async deleteRole(roleId: DeleteRoleApiSystemRolesRoleIdDeleteData['path']['role_id']): Promise<void> {
      await client.delete(`/system/roles/${roleId}`);
    },
    async listDepartments(): Promise<DepartmentItem[]> {
      return z.array(departmentSchema).parse(await client.get('/system/departments'));
    },
    async createDepartment(body: DepartmentDraft): Promise<DepartmentItem> {
      return departmentSchema.parse(await client.post('/system/departments', body));
    },
    async updateDepartment(deptId: number, body: DepartmentPatch): Promise<DepartmentItem> {
      return departmentSchema.parse(await client.patch(`/system/departments/${deptId}`, body));
    },
    async deleteDepartment(deptId: number): Promise<void> {
      await client.delete(`/system/departments/${deptId}`);
    },
    async listMenus(): Promise<MenuItem[]> {
      return z.array(menuSchema).parse(await client.get('/system/menus'));
    },
    async createMenu(body: MenuDraft): Promise<MenuItem> {
      return menuSchema.parse(await client.post('/system/menus', body));
    },
    async updateMenu(menuId: number, body: MenuPatch): Promise<MenuItem> {
      return menuSchema.parse(await client.patch(`/system/menus/${menuId}`, body));
    },
    async deleteMenu(menuId: number): Promise<void> {
      await client.delete(`/system/menus/${menuId}`);
    },
  };
}

export type UserDraft = UserCreateRequest;
export type UserPatch = UserUpdateRequest;
export type RoleDraft = RoleCreateRequest;
export type RolePatch = RoleUpdateRequest;

function toQuery(query: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  return params.toString();
}
