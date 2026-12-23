import { describe, expect, it, vi } from 'vitest';

import {
  createReferenceItemsDemoApi,
  createReferenceItemsHttpApi,
} from '../../src/modules/reference-examples/api/reference-items-api';

const draft = {
  name: '安全巡检助手',
  category: 'automation' as const,
  status: 'enabled' as const,
  owner: '测试人员',
};

describe('reference items API examples', () => {
  it('supports the complete in-memory CRUD flow used by the local demo', async () => {
    const api = createReferenceItemsDemoApi([]);

    const created = await api.create(draft);
    expect(created.name).toBe('安全巡检助手');

    const page = await api.list({ keyword: '巡检', status: 'all', page: 1, pageSize: 10 });
    expect(page.items).toHaveLength(1);

    const updated = await api.update(created.id, { ...draft, status: 'disabled' });
    expect(updated.status).toBe('disabled');

    await api.deleteItem(created.id);
    expect((await api.list({ keyword: '', status: 'all', page: 1, pageSize: 10 })).total).toBe(0);
  });

  it('adapts runtime.apiClient and validates API responses', async () => {
    const item = {
      id: 'item-1',
      ...draft,
      updatedAt: '2026-08-08T02:30:00.000Z',
    };
    const client = {
      get: vi.fn().mockResolvedValue({ items: [item], total: 1, page: 1, pageSize: 10 }),
      post: vi.fn().mockResolvedValue(item),
      put: vi.fn().mockResolvedValue(item),
      delete: vi.fn().mockResolvedValue(undefined),
    };
    const api = createReferenceItemsHttpApi(client);

    const page = await api.list({ keyword: '巡检', status: 'enabled', page: 1, pageSize: 10 });
    expect(page.total).toBe(1);
    expect(client.get).toHaveBeenCalledWith(
      '/reference-items?keyword=%E5%B7%A1%E6%A3%80&status=enabled&page=1&pageSize=10',
    );

    await api.create(draft);
    expect(client.post).toHaveBeenCalledWith('/reference-items', draft);
  });
});
