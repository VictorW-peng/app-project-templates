import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { createQueryClient } from '../../src/bootstrap/create-query-client';
import { ReferenceExamplesPage } from '../../src/modules/reference-examples/ReferenceExamplesPage';
import type { ReferenceItemsApi } from '../../src/modules/reference-examples/api/reference-items-api';
import { ReferenceCrudExample } from '../../src/modules/reference-examples/components/ReferenceCrudExample';

// 文本先确定唯一候选，仍按可访问角色和名称核对。避免 jsdom 为整组无关按钮计算样式。
function actionButton(scope: ReturnType<typeof within>, name: string | RegExp) {
  const button = scope.getByText(name).closest('button')!;
  return within(button.parentElement!).getByRole('button', { name }) as HTMLButtonElement;
}

// 这里验证按钮动作和权限状态。显式核对可用性后派发点击，避免重复模拟指针移动和悬停。
function clickAction(button: HTMLElement) {
  expect(button.matches(':disabled, [aria-disabled="true"]')).toBe(false);
  expect(getComputedStyle(button).pointerEvents).not.toBe('none');
  fireEvent.click(button);
}

function exampleTab(name: string) {
  const tab = screen.getByText(name).closest<HTMLElement>('[role="tab"]')!;
  return within(tab.parentElement!).getByRole('tab', { name });
}

describe('reference examples', () => {
  it('demonstrates a searchable CRUD page and permission state', async () => {
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={createQueryClient()}>
        <ReferenceExamplesPage />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('人员在岗监控')).toBeTruthy();

    // 只在操作区按角色和名称查找按钮，避免重复计算整张表中每个行操作的可访问名称。
    const search = screen.getByPlaceholderText('搜索应用名称、负责人');
    const toolbar = within(search.closest<HTMLElement>('.reference-examples__toolbar')!);
    act(() => search.focus());
    await user.keyboard('合同');
    expect(screen.getByDisplayValue('合同')).toBe(search);
    clickAction(actionButton(toolbar, /查\s*询/));
    expect(await screen.findByText('合同风险识别')).toBeTruthy();
    expect(screen.queryByText('人员在岗监控')).toBeNull();

    const row = within(screen.getByText('模拟管理权限').parentElement!);
    clickAction(row.getByRole('switch', { name: '模拟管理权限' }));
    expect(actionButton(toolbar, /新增应用/).disabled).toBe(true);
  }, 10_000);

  it('demonstrates workflow filtering and readonly permissions', async () => {
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={createQueryClient()}>
        <ReferenceExamplesPage />
      </QueryClientProvider>,
    );

    // 保留角色与可访问名称断言，只计算目标标签所在选项的样式与名称。
    clickAction(exampleTab('业务流程'));
    expect(await screen.findByText('华东仓储自动盘点能力开通')).toBeTruthy();

    const search = screen.getByPlaceholderText('搜索事项、申请人、部门');
    const toolbar = within(search.closest<HTMLElement>('.reference-examples__toolbar')!);
    // 过滤条件一次输入，不需要每个字母都重绘整张工作流表。
    act(() => search.focus());
    await user.paste('Oracle');
    expect(screen.getByDisplayValue('Oracle')).toBe(search);
    clickAction(actionButton(toolbar, /查\s*询/));
    expect(await screen.findByText('合同风险识别扩展到 Oracle 业务库')).toBeTruthy();
    expect(screen.queryByText('售后知识库大模型问答试点')).toBeNull();

    const actions = within(
      screen
        .getByLabelText('审核状态筛选')
        .closest<HTMLElement>('.reference-examples__workflow-actions')!,
    );
    clickAction(actionButton(actions, '切换为只读'));
    expect(await screen.findByText('当前为只读权限')).toBeTruthy();
    expect(actionButton(actions, '批量通过').disabled).toBe(true);
  }, 10_000);

  it('demonstrates a complex master-detail form', async () => {
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={createQueryClient()}>
        <ReferenceExamplesPage />
      </QueryClientProvider>,
    );

    clickAction(exampleTab('复杂表单'));
    expect(await screen.findByText('复杂表单样例')).toBeTruthy();

    // 非关键文本按整段粘贴，避免逐字触发校验和明细重绘。申请人和单价仍逐键输入。
    async function pasteField(label: string, value: string) {
      const field = screen.getByLabelText(label);
      act(() => field.focus());
      await user.paste(value);
      expect(screen.getByDisplayValue(value)).toBe(field);
    }

    await pasteField('申请标题', '华东仓储自动盘点能力开通');
    await user.type(screen.getByLabelText('申请人'), '林启明');
    await pasteField('归属部门', '供应链中心');
    await pasteField('资源名称', '盘点终端');
    await user.clear(screen.getByLabelText('单价'));
    await user.keyboard('128000');
    await pasteField('用途说明', '仓库夜间自动盘点');

    expect(screen.getByText('预算合计：¥128,000')).toBeTruthy();
  }, 30_000);

  it('documents permission and error handling matrix', async () => {
    render(
      <QueryClientProvider client={createQueryClient()}>
        <ReferenceExamplesPage />
      </QueryClientProvider>,
    );

    clickAction(exampleTab('权限异常矩阵'));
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
