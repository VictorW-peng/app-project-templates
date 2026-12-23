import { Alert, Button, Drawer, Form, Input, Popconfirm, Space, Table, Tag } from 'antd';
import dayjs from 'dayjs';
import { useMemo, useState } from 'react';

import { useOptionalAppRuntime } from '../../../shared/hooks/use-app-runtime';
import { getApiErrorMessage } from '../../../shared/api/api-error';
import { usePermission } from '../../../shared/hooks/use-permission';
import { createRuntimeStatesApi, type RuntimeStatesApi } from '../api/runtime-states-api';
import {
  useCreateRuntimeState,
  useDeleteRuntimeState,
  useRuntimeStates,
  useUpdateRuntimeState,
} from '../hooks/use-runtime-states';
import type {
  RuntimeStateDraft,
  RuntimeStateFilter,
  RuntimeStateItem,
} from '../model/runtime-state';

const initialFilter: RuntimeStateFilter = { limit: 10, sortOrder: 'desc' };

export function RuntimeStateContractExample() {
  const runtime = useOptionalAppRuntime();
  const permission = usePermission();
  const api = useMemo(
    () => (runtime ? createRuntimeStatesApi(runtime.apiClient) : undefined),
    [runtime],
  );
  if (!api) throw new Error('RuntimeStateContractExample requires AppRuntimeProvider');

  return (
    <RuntimeStateContractView
      api={api}
      canRead={permission.can('runtime-state:read')}
      canWrite={permission.can('runtime-state:write')}
    />
  );
}

export function RuntimeStateContractView({
  api,
  canRead,
  canWrite,
}: {
  api: RuntimeStatesApi;
  canRead: boolean;
  canWrite: boolean;
}) {
  if (!canRead) {
    return <Alert showIcon type="error" title="无权访问真实契约样例" />;
  }

  return <AuthorizedRuntimeStateContractView api={api} canWrite={canWrite} />;
}

function AuthorizedRuntimeStateContractView({
  api,
  canWrite,
}: {
  api: RuntimeStatesApi;
  canWrite: boolean;
}) {
  const [form] = Form.useForm<RuntimeStateDraft>();
  const [filter, setFilter] = useState(initialFilter);
  const [cursorHistory, setCursorHistory] = useState<Array<number | undefined>>([]);
  const [editing, setEditing] = useState<RuntimeStateItem>();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [formError, setFormError] = useState<string>();
  const query = useRuntimeStates(api, filter);
  const createMutation = useCreateRuntimeState(api);
  const updateMutation = useUpdateRuntimeState(api);
  const deleteMutation = useDeleteRuntimeState(api);

  function openCreate() {
    setEditing(undefined);
    setFormError(undefined);
    form.setFieldsValue({ component: '', status: '' });
    setDrawerOpen(true);
  }

  function openEdit(item: RuntimeStateItem) {
    setEditing(item);
    setFormError(undefined);
    form.setFieldsValue({ component: item.component, status: item.status });
    setDrawerOpen(true);
  }

  async function save(draft: RuntimeStateDraft) {
    try {
      if (editing) {
        await updateMutation.mutateAsync({ id: editing.id, version: editing.version, draft });
      } else {
        await createMutation.mutateAsync(draft);
      }
      setDrawerOpen(false);
    } catch (error) {
      setFormError(getApiErrorMessage(error));
    }
  }

  async function remove(item: RuntimeStateItem) {
    await deleteMutation.mutateAsync({ id: item.id, version: item.version });
  }

  return (
    <div className="reference-examples__stack">
      <Alert
        showIcon
        type="success"
        title="后端真实契约样例"
        description="连接 /api/demo/states，使用 OpenAPI 生成类型、Zod、runtime.apiClient、权限和 If-Match 乐观锁。与真实平台后端对齐时，请确认控制器与路径映射。"
      />
      <Space wrap>
        <Button type="primary" disabled={!canWrite} onClick={openCreate}>
          新增运行状态
        </Button>
        <Button loading={query.isFetching} onClick={() => query.refetch()}>
          刷新
        </Button>
      </Space>
      {query.isError ? (
        <Alert
          showIcon
          type="error"
          title="加载失败"
          description={getApiErrorMessage(query.error)}
        />
      ) : null}
      <Table<RuntimeStateItem>
        rowKey="id"
        loading={query.isPending}
        dataSource={query.data?.items ?? []}
        pagination={false}
        columns={[
          { title: '组件', dataIndex: 'component' },
          { title: '状态', dataIndex: 'status', render: (value: string) => <Tag>{value}</Tag> },
          { title: '版本', dataIndex: 'version', width: 80 },
          {
            title: '更新时间',
            dataIndex: 'updated_at',
            responsive: ['md'],
            render: (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm:ss'),
          },
          {
            title: '操作',
            key: 'actions',
            render: (_, item) => (
              <Space>
                <Button type="link" disabled={!canWrite} onClick={() => openEdit(item)}>
                  编辑
                </Button>
                <Popconfirm
                  title="确认删除该运行状态？"
                  okText="删除"
                  cancelText="取消"
                  disabled={!canWrite}
                  onConfirm={() => remove(item)}
                >
                  <Button type="link" danger disabled={!canWrite}>
                    删除
                  </Button>
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />
      <Space>
        <Button
          disabled={cursorHistory.length === 0}
          onClick={() => {
            const previous = cursorHistory.at(-1);
            setCursorHistory((current) => current.slice(0, -1));
            setFilter((current) => ({ ...current, cursor: previous }));
          }}
        >
          上一页
        </Button>
        <Button
          disabled={!query.data?.has_more || !query.data.next_cursor}
          onClick={() => {
            if (!query.data?.next_cursor) return;
            setCursorHistory((current) => [...current, filter.cursor]);
            setFilter((current) => ({ ...current, cursor: query.data?.next_cursor ?? undefined }));
          }}
        >
          下一页
        </Button>
      </Space>
      <Drawer
        open={drawerOpen}
        title={editing ? '编辑运行状态' : '新增运行状态'}
        onClose={() => setDrawerOpen(false)}
        footer={
          <Space className="reference-examples__drawer-actions">
            <Button onClick={() => setDrawerOpen(false)}>取消</Button>
            <Button
              type="primary"
              loading={createMutation.isPending || updateMutation.isPending}
              onClick={() => form.submit()}
            >
              保存
            </Button>
          </Space>
        }
      >
        {formError ? <Alert showIcon type="error" title={formError} /> : null}
        <Form form={form} layout="vertical" onFinish={save}>
          <Form.Item name="component" label="组件名称" rules={[{ required: true }]}>
            <Input maxLength={120} />
          </Form.Item>
          <Form.Item name="status" label="状态" rules={[{ required: true }]}>
            <Input maxLength={50} />
          </Form.Item>
        </Form>
      </Drawer>
    </div>
  );
}
