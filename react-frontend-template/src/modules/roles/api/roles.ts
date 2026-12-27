import type {
  RolePage,
  PermissionResponse,
  RoleResponse,
  CreateRole,
  SetPermissions,
} from '../../../generated/api';
import type { HttpClient } from '../../../shared/api/http-client';
import { pageResponse, pageQuery, dataResponse } from '../../../shared/api/application-response';
import { roleSchema, permissionCatalog } from '../model/role';
const path = '/admin/roles';
export async function getRoles(client: HttpClient, page: number, signal: AbortSignal) {
  return pageResponse(roleSchema).parse(
    await client.get<RolePage>(path + '?' + pageQuery(page), { signal }),
  );
}
export async function getPermissions(client: HttpClient, signal: AbortSignal) {
  return dataResponse(permissionCatalog).parse(
    await client.get<PermissionResponse>('/admin/permissions', { signal }),
  ).data;
}
export async function createRole(client: HttpClient, body: CreateRole) {
  return dataResponse(roleSchema).parse(await client.post<RoleResponse>(path, body)).data;
}
export async function setPermissions(client: HttpClient, id: number, body: SetPermissions) {
  return dataResponse(roleSchema).parse(
    await client.put<RoleResponse>(path + '/' + id + '/permissions', body),
  ).data;
}
