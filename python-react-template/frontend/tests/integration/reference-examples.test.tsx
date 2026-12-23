import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { createQueryClient } from '../../src/bootstrap/create-query-client';
import { ReferenceExamplesPage } from '../../src/modules/reference-examples/ReferenceExamplesPage';
import type { ReferenceItemsApi } from '../../src/modules/reference-examples/api/reference-items-api';
import { ReferenceCrudExample } from '../../src/modules/reference-examples/components/ReferenceCrudExample';

describe('reference examples', () => {
  it('demonstrates a searchable CRUD page and permission state', async () => {
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={createQueryClient()}>
        <ReferenceExamplesPage />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('人员在岗监控')).toBeTruthy();

    await user.type(screen.getByPlaceholderText('搜索应用名称、负责人'), '合同');
    await user.click(screen.getByRole('button', { name: /查询/ }));
    expect(await screen.findByText('合同风险识别')).toBeTruthy();
    expect(screen.queryByText('人员在岗监控')).toBeNull();

    await user.click(screen.getByRole('switch', { name: '模拟管理权限' }));
    expect((screen.getByRole('button', { name: /新增应用/ }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  }, 10_000);

  it('shows a stable user-facing error instead of leaking implementation details', async () => {
    const failingApi: ReferenceItemsApi = {
      list: async () => {
        throw new TypeError('ECONNREFUSED 10.0.0.8:5432');
      },
      create: async () => {
        throw new Error('not used');
      },
      update: async () => {
        throw new Error('not used');
      },
      deleteItem: async () => {
        throw new Error('not used');
      },
    };
    const queryClient = createQueryClient();
    queryClient.setDefaultOptions({ queries: { retry: false } });

    render(
      <QueryClientProvider client={queryClient}>
        <ReferenceCrudExample api={failingApi} />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('数据加载失败')).toBeTruthy();
    expect(screen.getByText('网络连接异常，请稍后重试。')).toBeTruthy();
    expect(screen.queryByText(/ECONNREFUSED/)).toBeNull();
  });
});
