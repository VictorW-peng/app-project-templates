import type {
  MemberPage,
  RoleOptionPage,
  MemberResponse,
  CreateMember,
  SetRoles,
  SetStatus,
  RoleOption,
} from '../../../generated/api';
import type { HttpClient } from '../../../shared/api/http-client';
import {
  pageResponse,
  pageQuery,
  dataResponse,
  roleOptionSchema,
} from '../../../shared/api/application-response';
import { memberSchema } from '../model/member';

const path = '/admin/members';
export async function getMembers(client: HttpClient, page: number, signal: AbortSignal) {
  return pageResponse(memberSchema).parse(
    await client.get<MemberPage>(path + '?' + pageQuery(page), { signal }),
  );
}
export async function getOptions(client: HttpClient, signal: AbortSignal) {
  const roles: RoleOption[] = [];
  for (let page = 1; ; page++) {
    const { rows, total } = pageResponse(roleOptionSchema).parse(
      await client.get<RoleOptionPage>(path + '/role-options?' + pageQuery(page, 100), { signal }),
    );
    roles.push(...rows);
    if (roles.length >= total || !rows.length) return roles;
  }
}
export async function createMember(client: HttpClient, body: CreateMember) {
  return dataResponse(memberSchema).parse(await client.post<MemberResponse>(path, body)).data;
}
export async function setRoles(client: HttpClient, id: number, body: SetRoles) {
  return dataResponse(memberSchema).parse(
    await client.put<MemberResponse>(path + '/' + id + '/roles', body),
  ).data;
}
export async function setStatus(client: HttpClient, id: number, body: SetStatus) {
  return dataResponse(memberSchema).parse(
    await client.put<MemberResponse>(path + '/' + id + '/status', body),
  ).data;
}
