import { DeleteOutlined, EditOutlined, KeyOutlined, PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { Button, Drawer, Form, Input, Modal, Popconfirm, Select, Space, Table, Tag, Typography, message } from 'antd';
import type { TableProps } from 'antd';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { DepartmentItem, UserItem } from '../../generated/api/types.gen';
import { ErrorState } from '../../shared/components/error-state/ErrorState';
import { PermissionGuard } from '../../shared/components/permission-guard/PermissionGuard';
import { useAppRuntime } from '../../shared/hooks/use-app-runtime';
import { useCan } from '../../shared/hooks/use-permission';
import { createSystemApi, type UserDraft, type UserPatch } from './api/system-api';
import './system.css';

type SearchFields = { username?: string; status?: number };
type UserFormValues = Omit<UserDraft, 'password'> & { password?: string; status?: number };
type PasswordFormValues = { password: string };

export function UsersPage() {
  const runtime = useAppRuntime();
  const api = createSystemApi(runtime.apiClient);
  const queryClient = useQueryClient();
  const [messageApi, messageContext] = message.useMessage();
  const [form] = Form.useForm<UserFormValues>();
  const [passwordForm] = Form.useForm<PasswordFormValues>();
  const [filters, setFilters] = useState<SearchFields>({});
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<UserItem | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [resetUser, setResetUser] = useState<UserItem | null>(null);
  const canAdd = useCan('system:user:add');
  const canEdit = useCan('system:user:edit');
  const canDelete = useCan('system:user:delete');
  const canReset = useCan('system:user:reset');
  const canListRoles = useCan('system:role:list');
  const canListDepartments = useCan('system:dept:list');
  const query = useQuery({
    queryKey: ['system', 'users', page, filters],
    queryFn: () => api.listUsers({ page, page_size: 20, ...filters }),
  });
  const rolesQuery = useQuery({
    queryKey: ['system', 'roles', 'form-options'],
    queryFn: () => api.listRoles({ page: 1, page_size: 100 }),
    enabled: drawerOpen && canListRoles,
  });
  const departmentsQuery = useQuery({
    queryKey: ['system', 'departments'],
    queryFn: () => api.listDepartments(),
    enabled: drawerOpen && canListDepartments,
  });
  const saveMutation = useMutation({
    mutationFn: (values: UserFormValues) => {
      if (editing) {
        const patch: UserPatch = {
          display_name: values.display_name,
          email: values.email,
          phone: values.phone,
          dept_id: values.dept_id,
          role_ids: values.role_ids,
          status: values.status,
        };
        return api.updateUser(editing.id, patch);
      }
      return api.createUser({
        username: values.username,
        password: values.password ?? '',
        display_name: values.display_name,
        email: values.email,
        phone: values.phone,
        dept_id: values.dept_id,
        role_ids: values.role_ids,
      });
    },
    onSuccess: () => {
      messageApi.success(editing ? '用户已更新' : '用户已创建');
      setDrawerOpen(false);
      queryClient.invalidateQueries({ queryKey: ['system', 'users'] });
    },
    onError: () => messageApi.error('保存失败，请检查服务连接或输入内容。'),
  });
  const deleteMutation = useMutation({
    mutationFn: (userId: number) => api.deleteUser(userId),
    onSuccess: () => {
      messageApi.success('用户已删除');
      queryClient.invalidateQueries({ queryKey: ['system', 'users'] });
    },
    onError: () => messageApi.error('删除失败，请稍后重试。'),
  });
  const resetMutation = useMutation({
    mutationFn: ({ userId, password }: { userId: number; password: string }) => api.resetUserPassword(userId, { password }),
    onSuccess: () => {
      messageApi.success('密码已重置');
      setResetUser(null);
      passwordForm.resetFields();
    },
    onError: () => messageApi.error('密码重置失败，请稍后重试。'),
  });

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    setDrawerOpen(true);
  };

  const openEdit = (item: UserItem) => {
    setEditing(item);
    form.setFieldsValue({
      username: item.username,
      display_name: item.display_name,
      email: item.email ?? undefined,
      phone: item.phone ?? undefined,
      dept_id: item.dept_id ?? undefined,
      role_ids: item.role_ids,
      status: item.status,
    });
    setDrawerOpen(true);
  };

  const columns: TableProps<UserItem>['columns'] = [
    { title: '账号', dataIndex: 'username', key: 'username' },
    { title: '姓名', dataIndex: 'display_name', key: 'display_name' },
    { title: '部门', dataIndex: 'dept_name', key: 'dept_name', render: (value) => value || '未分配' },
    {
      title: '角色',
      dataIndex: 'roles',
      key: 'roles',
      render: (roles: string[]) => (
        <Space wrap size={[4, 4]}>
          {roles.length ? roles.map((role) => <Tag key={role}>{role}</Tag>) : <Typography.Text type="secondary">无</Typography.Text>}
        </Space>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (value: number) => <Tag color={value === 1 ? 'success' : 'default'}>{value === 1 ? '正常' : '停用'}</Tag>,
    },
    { title: '更新时间', dataIndex: 'updated_at', key: 'updated_at' },
    {
      title: '操作',
      key: 'actions',
      fixed: 'right',
      width: 148,
      render: (_, item) => (
        <Space size="small">
          {canEdit ? <Button type="link" icon={<EditOutlined />} title="编辑用户" aria-label={`编辑${item.display_name}`} onClick={() => openEdit(item)} /> : null}
          {canReset ? <Button type="link" icon={<KeyOutlined />} title="重置密码" aria-label={`重置${item.display_name}的密码`} onClick={() => { setResetUser(item); passwordForm.resetFields(); }} /> : null}
          {canDelete ? <Popconfirm title="删除用户" description={`确定删除“${item.display_name}”吗？删除后账号将不能登录。`} okText="删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => deleteMutation.mutateAsync(item.id)}><Button type="link" danger icon={<DeleteOutlined />} title="删除用户" aria-label={`删除${item.display_name}`} /></Popconfirm> : null}
        </Space>
      ),
    },
  ];

  return (
    <PermissionGuard permission="system:user:list">
      {messageContext}
      <div className="system-page">
        <div className="system-page__toolbar">
          <div>
            <Typography.Title level={2}>用户管理</Typography.Title>
            <Typography.Text type="secondary">维护后台账号、组织归属和角色关系。</Typography.Text>
          </div>
          {canAdd ? <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>新建用户</Button> : null}
        </div>
        <Form<SearchFields>
          className="system-filter-bar"
          layout="inline"
          onFinish={(values) => { setPage(1); setFilters(values); }}
        >
          <Form.Item name="username"><Input allowClear placeholder="搜索账号或姓名" prefix={<SearchOutlined />} /></Form.Item>
          <Form.Item name="status"><Select allowClear placeholder="全部状态" options={[{ label: '正常', value: 1 }, { label: '停用', value: 0 }]} /></Form.Item>
          <Button htmlType="submit" type="primary" icon={<SearchOutlined />}>查询</Button>
          <Button icon={<ReloadOutlined />} onClick={() => { setPage(1); setFilters({}); }}>重置</Button>
        </Form>
        {query.isError ? <ErrorState title="用户列表加载失败" message="请检查服务连接后重试。" /> : null}
        <Table<UserItem>
          rowKey="id"
          columns={columns}
          dataSource={query.data?.items ?? []}
          loading={query.isLoading || query.isFetching}
          locale={{ emptyText: '暂无用户数据' }}
          pagination={{ current: page, pageSize: query.data?.page_size ?? 20, total: query.data?.total ?? 0, showSizeChanger: false, onChange: setPage }}
          scroll={{ x: 980 }}
        />
      </div>
      <Drawer
        title={editing ? '编辑用户' : '新建用户'}
        open={drawerOpen}
        size="large"
        destroyOnHidden
        onClose={() => setDrawerOpen(false)}
        extra={<Button type="primary" loading={saveMutation.isPending} onClick={() => form.submit()}>保存</Button>}
      >
        <Form<UserFormValues> form={form} layout="vertical" onFinish={(values) => saveMutation.mutate(values)}>
          <Form.Item name="username" label="登录账号" rules={[{ required: true, message: '请输入登录账号' }]}><Input disabled={Boolean(editing)} maxLength={64} /></Form.Item>
          {!editing ? <Form.Item name="password" label="初始密码" rules={[{ required: true, min: 8, message: '密码至少 8 位' }]}><Input.Password maxLength={256} /></Form.Item> : null}
          <Form.Item name="display_name" label="姓名" rules={[{ required: true, message: '请输入姓名' }]}><Input maxLength={128} /></Form.Item>
          <Space size="large" className="system-form-row" wrap>
            <Form.Item name="email" label="邮箱"><Input maxLength={128} /></Form.Item>
            <Form.Item name="phone" label="手机号"><Input maxLength={32} /></Form.Item>
          </Space>
          <Form.Item name="dept_id" label="所属部门"><Select allowClear placeholder="请选择部门" options={flattenDepartments(departmentsQuery.data ?? []).map((dept) => ({ label: dept.dept_name, value: dept.id }))} loading={departmentsQuery.isLoading} /></Form.Item>
          <Form.Item name="role_ids" label="角色"><Select mode="multiple" placeholder="请选择角色" options={(rolesQuery.data?.items ?? []).map((role) => ({ label: role.role_name, value: role.id }))} loading={rolesQuery.isLoading} /></Form.Item>
          {editing ? <Form.Item name="status" label="账号状态"><Select options={[{ label: '正常', value: 1 }, { label: '停用', value: 0 }]} /></Form.Item> : null}
        </Form>
      </Drawer>
      <Modal
        title={`重置${resetUser?.display_name ?? ''}的密码`}
        open={Boolean(resetUser)}
        destroyOnHidden
        onCancel={() => setResetUser(null)}
        okText="确认重置"
        cancelText="取消"
        confirmLoading={resetMutation.isPending}
        onOk={() => passwordForm.submit()}
      >
        <Form<PasswordFormValues> form={passwordForm} layout="vertical" onFinish={(values) => resetUser && resetMutation.mutate({ userId: resetUser.id, password: values.password })}>
          <Form.Item name="password" label="新密码" rules={[{ required: true, min: 8, message: '密码至少 8 位' }]}><Input.Password maxLength={256} /></Form.Item>
        </Form>
      </Modal>
    </PermissionGuard>
  );
}

function flattenDepartments(nodes: DepartmentItem[]): DepartmentItem[] {
  return nodes.flatMap((node) => [node, ...flattenDepartments(node.children ?? [])]);
}
