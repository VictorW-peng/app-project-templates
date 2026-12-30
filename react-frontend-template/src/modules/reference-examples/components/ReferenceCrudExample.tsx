import { Plus, RefreshCw, Search } from 'lucide-react';
import {
  Alert,
  Button,
  Descriptions,
  Drawer,
  Empty,
  Input,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
  type TableColumnsType,
} from 'antd';
import dayjs from 'dayjs';
import { useMemo, useState } from 'react';

import { getApiErrorMessage } from '../../../shared/api/api-error';
import { createReferenceItemsDemoApi, type ReferenceItemsApi } from '../api/reference-items-api';
import {
  useCreateReferenceItem,
  useDeleteReferenceItem,
  useReferenceItems,
  useUpdateReferenceItem,
} from '../hooks/use-reference-items';
import {
  referenceCategoryLabels,
  referenceStatusLabels,
  type ReferenceItem,
  type ReferenceItemDraft,
  type ReferenceItemFilter,
  type ReferenceItemStatus,
} from '../model/reference-item';
import { ReferenceItemFormDrawer } from './ReferenceItemFormDrawer';

const defaultFilter: ReferenceItemFilter = {
  keyword: '',
  status: 'all',
  page: 1,
  pageSize: 5,
};

interface ReferenceCrudExampleProps {
  api?: ReferenceItemsApi;
}

export function ReferenceCrudExample({ api: providedApi }: ReferenceCrudExampleProps = {}) {
  const demoApi = useMemo(() => createReferenceItemsDemoApi(), []);
  const api = providedApi ?? demoApi;
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState<ReferenceItemStatus | 'all'>('all');
  const [filter, setFilter] = useState(defaultFilter);
  const [canManage, setCanManage] = useState(true);
  const [editingItem, setEditingItem] = useState<ReferenceItem>();
  const [detailItem, setDetailItem] = useState<ReferenceItem>();
  const [formOpen, setFormOpen] = useState(false);
  const [feedback, setFeedback] = useState<string>();
  const [formError, setFormError] = useState<string>();

  const query = useReferenceItems(api, filter);
  const createMutation = useCreateReferenceItem(api);
  const updateMutation = useUpdateReferenceItem(api);
  const deleteMutation = useDeleteReferenceItem(api);

  function search() {
    setFilter((current) => ({ ...current, keyword, status, page: 1 }));
  }

  function reset() {
    setKeyword('');
    setStatus('all');
    setFilter(defaultFilter);
  }

  function openCreate() {
    setEditingItem(undefined);
    setFormError(undefined);
    setFormOpen(true);
  }

  function openEdit(item: ReferenceItem) {
    setEditingItem(item);
    setFormError(undefined);
    setFormOpen(true);
  }

  async function submitForm(draft: ReferenceItemDraft) {
    try {
      if (editingItem) {
        await updateMutation.mutateAsync({ id: editingItem.id, draft });
        setFeedback('应用信息已更新。');
      } else {
        await createMutation.mutateAsync(draft);
        setFeedback('应用已创建。');
      }
      setFormOpen(false);
      setFormError(undefined);
    } catch (error) {
      setFormError(
        getApiErrorMessage(error, {
          resource_already_exists: '应用名称已存在，请更换名称。',
          validation_error: '应用信息不符合要求，请检查后重试。',
        }),
      );
    }
  }

  async function deleteItem(item: ReferenceItem) {
    try {
      await deleteMutation.mutateAsync(item.id);
      setFeedback(`“${item.name}”已删除。`);
    } catch (error) {
      setFeedback(getApiErrorMessage(error));
    }
  }

  const columns: TableColumnsType<ReferenceItem> = [
    {
      title: '应用名称',
      dataIndex: 'name',
      ellipsis: true,
      render: (value: string, item) => (
        <Button
          type="link"
          className="reference-examples__link-button"
          onClick={() => setDetailItem(item)}
        >
          {value}
        </Button>
      ),
    },
    {
      title: '分类',
      dataIndex: 'category',
      responsive: ['md'],
      render: (value: ReferenceItem['category']) => referenceCategoryLabels[value],
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 96,
      render: (value: ReferenceItem['status']) => (
        <Tag color={value === 'enabled' ? 'success' : 'default'}>
          {referenceStatusLabels[value]}
        </Tag>
      ),
    },
    { title: '负责人', dataIndex: 'owner', width: 100, responsive: ['sm'] },
    {
      title: '更新时间',
      dataIndex: 'updatedAt',
      width: 160,
      responsive: ['lg'],
      render: (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm'),
    },
    {
      title: '操作',
      key: 'actions',
      width: 144,
      render: (_, item) => (
        <Space size={4}>
          <Button type="link" disabled={!canManage} onClick={() => openEdit(item)}>
            编辑
          </Button>
          <Popconfirm
            title="确认删除该应用？"
            description="删除后无法恢复。"
            okText="删除"
            cancelText="取消"
            okButtonProps={{ danger: true }}
            disabled={!canManage}
            onConfirm={() => deleteItem(item)}
          >
            <Button type="link" danger disabled={!canManage}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div className="reference-examples__stack">
      <Alert
        showIcon
        type="info"
        title="黄金 CRUD 样例"
        description="数据由模块内存 API 提供；真实业务将同一接口替换为 createReferenceItemsHttpApi(runtime.apiClient)。"
      />
      <div className="reference-examples__permission-row">
        <Typography.Text>模拟管理权限</Typography.Text>
        <Switch
          aria-label="模拟管理权限"
          checked={canManage}
          checkedChildren="有权限"
          unCheckedChildren="只读"
          onChange={setCanManage}
        />
      </div>
      <div className="reference-examples__toolbar">
        <Input
          allowClear
          value={keyword}
          prefix={<Search size={14} aria-hidden="true" />}
          placeholder="搜索应用名称、负责人"
          onChange={(event) => setKeyword(event.target.value)}
          onPressEnter={search}
        />
        <Select
          value={status}
          aria-label="状态筛选"
          onChange={setStatus}
          options={[
            { value: 'all', label: '全部状态' },
            { value: 'enabled', label: '已启用' },
            { value: 'disabled', label: '已停用' },
          ]}
        />
        <Space wrap>
          <Button type="primary" icon={<Search size={14} aria-hidden="true" />} onClick={search}>
            查询
          </Button>
          <Button onClick={reset}>重置</Button>
          <Button
            icon={<RefreshCw size={14} aria-hidden="true" />}
            loading={query.isFetching}
            onClick={() => query.refetch()}
          >
            刷新
          </Button>
          <Button
            type="primary"
            icon={<Plus size={14} aria-hidden="true" />}
            disabled={!canManage}
            onClick={openCreate}
          >
            新增应用
          </Button>
        </Space>
      </div>
      {feedback ? (
        <Alert
          closable={{ onClose: () => setFeedback(undefined) }}
          showIcon
          type="success"
          title={feedback}
        />
      ) : null}
      {query.isError ? (
        <Alert
          showIcon
          type="error"
          title="数据加载失败"
          description={getApiErrorMessage(query.error)}
          action={<Button onClick={() => query.refetch()}>重新加载</Button>}
        />
      ) : null}
      <Table<ReferenceItem>
        rowKey="id"
        loading={query.isPending}
        columns={columns}
        dataSource={query.data?.items ?? []}
        locale={{
          emptyText: (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无符合条件的数据" />
          ),
        }}
        pagination={{
          current: filter.page,
          pageSize: filter.pageSize,
          total: query.data?.total ?? 0,
          showSizeChanger: true,
          showTotal: (total) => `共 ${total} 条`,
          onChange: (page, pageSize) => setFilter((current) => ({ ...current, page, pageSize })),
        }}
      />
      <ReferenceItemFormDrawer
        open={formOpen}
        item={editingItem}
        submitting={createMutation.isPending || updateMutation.isPending}
        errorMessage={formError}
        onClose={() => setFormOpen(false)}
        onSubmit={submitForm}
      />
      <Drawer
        open={Boolean(detailItem)}
        title="应用详情"
        size="min(640px, calc(100vw - 24px))"
        onClose={() => setDetailItem(undefined)}
      >
        {detailItem ? (
          <Descriptions bordered column={1} size="small">
            <Descriptions.Item label="应用名称">{detailItem.name}</Descriptions.Item>
            <Descriptions.Item label="分类">
              {referenceCategoryLabels[detailItem.category]}
            </Descriptions.Item>
            <Descriptions.Item label="状态">
              {referenceStatusLabels[detailItem.status]}
            </Descriptions.Item>
            <Descriptions.Item label="负责人">{detailItem.owner}</Descriptions.Item>
            <Descriptions.Item label="更新时间">
              {dayjs(detailItem.updatedAt).format('YYYY-MM-DD HH:mm')}
            </Descriptions.Item>
          </Descriptions>
        ) : null}
      </Drawer>
    </div>
  );
}
