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
    await user.click(screen.getByRole('button', { name: /查\s*询/ }));
    expect(await screen.findByText('合同风险识别')).toBeTruthy();
    expect(screen.queryByText('人员在岗监控')).toBeNull();

    await user.click(screen.getByRole('switch', { name: '模拟管理权限' }));
    expect((screen.getByRole('button', { name: /新增应用/ }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  }, 10_000);

  it('demonstrates workflow filtering and readonly permissions', async () => {
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={createQueryClient()}>
        <ReferenceExamplesPage />
      </QueryClientProvider>,
    );

    await user.click(screen.getByRole('tab', { name: '业务流程' }));
    expect(await screen.findByText('华东仓储自动盘点能力开通')).toBeTruthy();

    await user.type(screen.getByPlaceholderText('搜索事项、申请人、部门'), 'Oracle');
    await user.click(screen.getByRole('button', { name: /查\s*询/ }));
    expect(await screen.findByText('合同风险识别扩展到 Oracle 业务库')).toBeTruthy();
    expect(screen.queryByText('售后知识库大模型问答试点')).toBeNull();

    await user.click(screen.getByRole('button', { name: '切换为只读' }));
    expect(await screen.findByText('当前为只读权限')).toBeTruthy();
    expect((screen.getByRole('button', { name: '批量通过' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  }, 10_000);

  it('demonstrates a complex master-detail form', async () => {
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={createQueryClient()}>
        <ReferenceExamplesPage />
      </QueryClientProvider>,
    );

    await user.click(screen.getByRole('tab', { name: '复杂表单' }));
    expect(await screen.findByText('复杂表单样例')).toBeTruthy();

    await user.type(screen.getByLabelText('申请标题'), '华东仓储自动盘点能力开通');
    await user.type(screen.getByLabelText('申请人'), '林启明');
    await user.type(screen.getByLabelText('归属部门'), '供应链中心');
    await user.type(screen.getByLabelText('资源名称'), '盘点终端');
    await user.clear(screen.getByLabelText('单价'));
    await user.type(screen.getByLabelText('单价'), '128000');
    await user.type(screen.getByLabelText('用途说明'), '仓库夜间自动盘点');

    expect(screen.getByText('预算合计：¥128,000')).toBeTruthy();
  }, 10_000);

  it('documents permission and error handling matrix', async () => {
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={createQueryClient()}>
        <ReferenceExamplesPage />
      </QueryClientProvider>,
    );

    await user.click(screen.getByRole('tab', { name: '权限异常矩阵' }));
    expect(await screen.findByText('权限和异常矩阵样例')).toBeTruthy();
    expect(screen.getByText('business:demo:list')).toBeTruthy();
    expect(screen.getByText('conflict')).toBeTruthy();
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
