import type { HttpClient } from '../../../shared/api/http-client';
import {
  runtimeStateCreateSchema,
  runtimeStateItemSchema,
  runtimeStatePageSchema,
  runtimeStateUpdateSchema,
  type RuntimeStateDraft,
  type RuntimeStateFilter,
  type RuntimeStateItem,
  type RuntimeStatePage,
} from '../model/runtime-state';

export interface RuntimeStatesApi {
  list(filter: RuntimeStateFilter): Promise<RuntimeStatePage>;
  create(draft: RuntimeStateDraft): Promise<RuntimeStateItem>;
  update(id: number, version: number, draft: Partial<RuntimeStateDraft>): Promise<RuntimeStateItem>;
  deleteItem(id: number, version: number): Promise<void>;
}

export function createRuntimeStatesApi(client: HttpClient): RuntimeStatesApi {
  return {
    async list(filter) {
      const search = new URLSearchParams({
        limit: String(filter.limit),
        sort_order: filter.sortOrder,
      });
      if (filter.cursor !== undefined) search.set('cursor', String(filter.cursor));
      if (filter.component) search.set('component', filter.component);
      if (filter.status) search.set('status', filter.status);

      const body = await client.get<unknown>(`/demo/states?${search.toString()}`);
      return runtimeStatePageSchema.parse(body);
    },
    async create(draft) {
      const body = await client.post<unknown>(
        '/demo/states',
        runtimeStateCreateSchema.parse(draft),
      );
      return runtimeStateItemSchema.parse(body);
    },
    async update(id, version, draft) {
      const body = await client.patch<unknown>(
        `/demo/states/${id}`,
        runtimeStateUpdateSchema.parse(draft),
        { headers: { 'If-Match': `"${version}"` } },
      );
      return runtimeStateItemSchema.parse(body);
    },
    async deleteItem(id, version) {
      await client.delete(`/demo/states/${id}`, {
        headers: { 'If-Match': `"${version}"` },
      });
    },
  };
}
