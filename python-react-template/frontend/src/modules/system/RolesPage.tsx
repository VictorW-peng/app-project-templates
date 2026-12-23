import { DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { Button, Drawer, Form, Input, Popconfirm, Select, Space, Table, Tag, Tree, Typography, message } from 'antd';
import type { TableProps } from 'antd';
import type { DataNode } from 'antd/es/tree';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { MenuItem, RoleItem } from '../../generated/api/types.gen';
import { ErrorState } from '../../shared/components/error-state/ErrorState';
import { PermissionGuard } from '../../shared/components/permission-guard/PermissionGuard';
import { useAppRuntime } from '../../shared/hooks/use-app-runtime';
import { useCan } from '../../shared/hooks/use-permission';
import { createSystemApi, type RoleDraft, type RolePatch } from './api/system-api';
import './system.css';

type SearchFields = { role_name?: string; status?: number };
type RoleFormValues = RoleDraft;

export function RolesPage() {
  const runtime = useAppRuntime();
  const api = createSystemApi(runtime.apiClient);
  const queryClient = useQueryClient();
  const [messageApi, messageContext] = message.useMessage();
  const [form] = Form.useForm<RoleFormValues>();
  const [filters, setFilters] = useState<SearchFields>({});
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<RoleItem | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedMenuIds, setSelectedMenuIds] = useState<number[]>([]);
  const canAdd = useCan('system:role:add');
  const canEdit = useCan('system:role:edit');
  const canDelete = useCan('system:role:delete');
  const canListMenus = useCan('system:menu:list');
  const query = useQuery({
    queryKey: ['system', 'roles', page, filters],
    queryFn: () => api.listRoles({ page, page_size: 20, ...filters }),
  });
  const menusQuery = useQuery({
    queryKey: ['system', 'menus'],
    queryFn: () => api.listMenus(),
    enabled: drawerOpen && canListMenus,
  });
  const saveMutation = useMutation({
    mutationFn: (values: RoleFormValues) => editing
      ? api.updateRole(editing.id, { ...values, menu_ids: selectedMenuIds } as RolePatch)
      : api.createRole({ ...values, menu_ids: selectedMenuIds }),
    onSuccess: () => {
      messageApi.success(editing ? '角色已更新' : '角色已创建');
      setDrawerOpen(false);
      queryClient.invalidateQueries({ queryKey: ['system', 'roles'] });
    },
    onError: () => messageApi.error('保存失败，请检查服务连接或输入内容。'),
  });
  const deleteMutation = useMutation({
    mutationFn: (roleId: number) => api.deleteRole(roleId),
    onSuccess: () => {
      messageApi.success('角色已删除');
      queryClient.invalidateQueries({ queryKey: ['system', 'roles'] });
    },
    onError: () => messageApi.error('删除失败，请稍后重试。'),
  });

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ data_scope: 'self' });
    setSelectedMenuIds([]);
    setDrawerOpen(true);
  };

  const openEdit = (item: RoleItem) => {
    setEditing(item);
    form.setFieldsValue({
      role_key: item.role_key,
      role_name: item.role_name,
      data_scope: item.data_scope,
      remark: item.remark ?? undefined,
    });
    setSelectedMenuIds(item.menu_ids);
    setDrawerOpen(true);
  };

  const columns: TableProps<RoleItem>['columns'] = [
    { title: '角色名称', dataIndex: 'role_name', key: 'role_name' },
    { title: '角色标识', dataIndex: 'role_key', key: 'role_key' },
    { title: '数据范围', dataIndex: 'data_scope', key: 'data_scope', render: (value) => dataScopeLabel[value] ?? value },
    { title: '备注', dataIndex: 'remark', key: 'remark', render: (value) => value || '无' },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (value: number) => <Tag color={value === 1 ? 'success' : 'default'}>{value === 1 ? '正常' : '停用'}</Tag>,
    },
    {
      title: '操作',
      key: 'actions',
      fixed: 'right',
      width: 116,
      render: (_, item) => (
        <Space size="small">
          {canEdit ? <Button type="link" icon={<EditOutlined />} title="编辑角色" aria-label={`编辑${item.role_name}`} onClick={() => openEdit(item)} /> : null}
          {canDelete ? <Popconfirm title="删除角色" description={`确定删除“${item.role_name}”吗？删除后关联用户将失去该角色。`} okText="删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => deleteMutation.mutateAsync(item.id)}><Button type="link" danger icon={<DeleteOutlined />} title="删除角色" aria-label={`删除${item.role_name}`} /></Popconfirm> : null}
        </Space>
      ),
    },
  ];

  return (
    <PermissionGuard permission="system:role:list">
      {messageContext}
      <div className="system-page">
        <div className="system-page__toolbar">
          <div>
            <Typography.Title level={2}>角色管理</Typography.Title>
            <Typography.Text type="secondary">维护角色标识、数据范围和菜单权限关系。</Typography.Text>
          </div>
          {canAdd ? <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>新建角色</Button> : null}
        </div>
        <Form<SearchFields>
          className="system-filter-bar"
          layout="inline"
          onFinish={(values) => { setPage(1); setFilters(values); }}
        >
          <Form.Item name="role_name"><Input allowClear placeholder="搜索角色名称" prefix={<SearchOutlined />} /></Form.Item>
          <Form.Item name="status"><Select allowClear placeholder="全部状态" options={[{ label: '正常', value: 1 }, { label: '停用', value: 0 }]} /></Form.Item>
          <Button htmlType="submit" type="primary" icon={<SearchOutlined />}>查询</Button>
          <Button icon={<ReloadOutlined />} onClick={() => { setPage(1); setFilters({}); }}>重置</Button>
        </Form>
        {query.isError ? <ErrorState title="角色列表加载失败" message="请检查服务连接后重试。" /> : null}
        <Table<RoleItem>
          rowKey="id"
          columns={columns}
          dataSource={query.data?.items ?? []}
          loading={query.isLoading || query.isFetching}
          locale={{ emptyText: '暂无角色数据' }}
          pagination={{ current: page, pageSize: query.data?.page_size ?? 20, total: query.data?.total ?? 0, showSizeChanger: false, onChange: setPage }}
          scroll={{ x: 720 }}
        />
      </div>
      <Drawer
        title={editing ? '编辑角色' : '新建角色'}
        open={drawerOpen}
        size="large"
        destroyOnHidden
        onClose={() => setDrawerOpen(false)}
        extra={<Button type="primary" loading={saveMutation.isPending} onClick={() => form.submit()}>保存</Button>}
      >
        <Form<RoleFormValues> form={form} layout="vertical" onFinish={(values) => saveMutation.mutate(values)}>
          <Form.Item name="role_key" label="角色标识" rules={[{ required: true, message: '请输入角色标识' }]}><Input disabled={Boolean(editing)} maxLength={64} placeholder="例如 system-admin" /></Form.Item>
          <Form.Item name="role_name" label="角色名称" rules={[{ required: true, message: '请输入角色名称' }]}><Input maxLength={128} /></Form.Item>
          <Form.Item name="data_scope" label="数据范围" rules={[{ required: true, message: '请选择数据范围' }]}>
            <Select options={Object.entries(dataScopeLabel).map(([value, label]) => ({ value, label }))} />
          </Form.Item>
          <Form.Item name="remark" label="备注"><Input.TextArea rows={4} maxLength={500} showCount /></Form.Item>
          <Form.Item label="菜单权限">
            <Tree
              checkable
              defaultExpandAll
              checkedKeys={selectedMenuIds}
              onCheck={(keys) => setSelectedMenuIds((Array.isArray(keys) ? keys : keys.checked).map(Number))}
              treeData={(menusQuery.data ?? []).map(toMenuTreeNode)}
            />
          </Form.Item>
        </Form>
      </Drawer>
    </PermissionGuard>
  );
}

const dataScopeLabel: Record<string, string> = {
  all: '全部数据',
  dept: '本部门数据',
  dept_and_sub: '本部门及下级',
  self: '仅本人数据',
};

function toMenuTreeNode(node: MenuItem): DataNode {
  return {
    key: node.id,
    title: node.permission ? `${node.menu_name} (${node.permission})` : node.menu_name,
    children: (node.children ?? []).map(toMenuTreeNode),
  };
}
