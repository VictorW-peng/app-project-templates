import type {
  PendingPage,
  SourcePage,
  MemberResponse,
  XinjingIdentitiesData,
} from '../../../generated/xinjing';
import type { HttpClient } from '../../../shared/api/http-client';
import { pageResponse, pageQuery, dataResponse } from '../../../shared/api/application-response';
import { memberSchema } from '../model/member';
import {
  pendingSchema,
  sourceSchema,
  type IdentityLink,
  type IdentitySource,
} from '../model/xinjing';

const path: XinjingIdentitiesData['url'] = '/admin/xinjing/identities';

export async function getPending(client: HttpClient, page: number, signal: AbortSignal) {
  return pageResponse(pendingSchema).parse(
    await client.get<PendingPage>(path + '?' + pageQuery(page), { signal }),
  );
}

export async function getSources(client: HttpClient, ids: number[], signal: AbortSignal) {
  const result = new Map<number, IdentitySource>();
  if (!ids.length) return result;
  const query = new URLSearchParams();
  for (const id of ids) query.append('member_ids', String(id));
  const { rows } = pageResponse(sourceSchema).parse(
    await client.get<SourcePage>(path + '?' + query.toString(), { signal }),
  );
  for (const row of rows) result.set(row.member_id, row);
  if (ids.length !== rows.length || ids.some((id) => !result.has(id)))
    throw new Error('Incomplete member sources');
  return result;
}

export async function linkIdentity(client: HttpClient, body: IdentityLink) {
  return dataResponse(memberSchema).parse(await client.post<MemberResponse>(path, body)).data;
}
