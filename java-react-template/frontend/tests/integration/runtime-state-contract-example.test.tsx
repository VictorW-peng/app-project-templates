import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../../src/bootstrap/create-query-client';
import type { RuntimeStatesApi } from '../../src/modules/reference-examples/api/runtime-states-api';
import { RuntimeStateContractView } from '../../src/modules/reference-examples/components/RuntimeStateContractExample';

function apiFixture(): RuntimeStatesApi {
  return {
    list: vi.fn().mockResolvedValue({
      items: [
        {
          id: 7,
          component: 'scheduler',
          status: 'ready',
          version: 2,
          created_at: '2026-08-09T00:00:00Z',
          updated_at: '2026-08-09T01:00:00Z',
          created_by: 'SYSTEM',
          updated_by: 'SYSTEM',
        },
      ],
      limit: 10,
      next_cursor: null,
      has_more: false,
    }),
    create: vi.fn(),
    update: vi.fn(),
    deleteItem: vi.fn(),
  };
}

describe('real FastAPI contract example', () => {
  it('renders validated backend data and applies write permission', async () => {
    const api = apiFixture();
    render(
      <QueryClientProvider client={createQueryClient()}>
        <RuntimeStateContractView api={api} canRead canWrite={false} />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('scheduler')).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: '新增运行状态' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(api.list).toHaveBeenCalledOnce();
  });

  it('does not request protected data when read permission is absent', () => {
    const api = apiFixture();
    render(
      <QueryClientProvider client={createQueryClient()}>
        <RuntimeStateContractView api={api} canRead={false} canWrite={false} />
      </QueryClientProvider>,
    );

    expect(screen.getByText('无权访问真实契约样例')).toBeTruthy();
    expect(api.list).not.toHaveBeenCalled();
  });
});
