import { describe, expect, it, vi } from 'vitest';

import { createRuntimeStatesApi } from '../../src/modules/reference-examples/api/runtime-states-api';
import type { HttpClient } from '../../src/shared/api/http-client';

const item = {
  id: 7,
  component: 'scheduler',
  status: 'ready',
  version: 2,
  created_at: '2026-08-09T00:00:00Z',
  updated_at: '2026-08-09T01:00:00Z',
  created_by: 'SYSTEM',
  updated_by: 'SYSTEM',
};

function clientFixture(): HttpClient {
  return {
    request: vi.fn(),
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
    postForm: vi.fn(),
    download: vi.fn(),
  };
}

describe('runtime states OpenAPI adapter', () => {
  it('encodes the cursor list contract and validates the response', async () => {
    const client = clientFixture();
    vi.mocked(client.get).mockResolvedValue({
      items: [item],
      limit: 20,
      next_cursor: 7,
      has_more: true,
    });
    const api = createRuntimeStatesApi(client);

    await expect(
      api.list({ limit: 20, cursor: 3, component: 'scheduler', sortOrder: 'desc' }),
    ).resolves.toMatchObject({ items: [{ id: 7 }], next_cursor: 7 });
    expect(client.get).toHaveBeenCalledWith(
      '/demo/states?limit=20&sort_order=desc&cursor=3&component=scheduler',
    );
  });

  it('sends the generated mutation shape and quoted If-Match version', async () => {
    const client = clientFixture();
    vi.mocked(client.post).mockResolvedValue(item);
    vi.mocked(client.patch).mockResolvedValue({ ...item, status: 'degraded', version: 3 });
    const api = createRuntimeStatesApi(client);

    await api.create({ component: 'scheduler', status: 'ready' });
    await api.update(7, 2, { status: 'degraded' });
    await api.deleteItem(7, 3);

    expect(client.post).toHaveBeenCalledWith('/demo/states', {
      component: 'scheduler',
      status: 'ready',
    });
    expect(client.patch).toHaveBeenCalledWith(
      '/demo/states/7',
      { status: 'degraded' },
      { headers: { 'If-Match': '"2"' } },
    );
    expect(client.delete).toHaveBeenCalledWith('/demo/states/7', {
      headers: { 'If-Match': '"3"' },
    });
  });

  it('rejects a backend response that drifts from the OpenAPI-aligned runtime schema', async () => {
    const client = clientFixture();
    vi.mocked(client.get).mockResolvedValue({ items: [{ id: 'wrong' }], total: 1 });

    await expect(
      createRuntimeStatesApi(client).list({ limit: 20, sortOrder: 'desc' }),
    ).rejects.toThrow();
  });
});
