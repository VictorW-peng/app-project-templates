import { DeleteOutlined, DownloadOutlined, EditOutlined, KeyOutlined, PlusOutlined, SearchOutlined, UploadOutlined } from '@ant-design/icons';
import { Button, Form, Input, Modal, Popconfirm, Select, Space, Table, message } from 'antd';
import type { TableProps } from 'antd';
import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { saveDownloadedFile } from '../../shared/api/download-file';
import { PermissionGuard } from '../../shared/components/permission-guard/PermissionGuard';
import { RuoyiPage, RuoyiRightToolbar, useRuoyiColumns } from '../../shared/components/ruoyi-page/RuoyiPage';
import { useAppRuntime } from '../../shared/hooks/use-app-runtime';
import { useCan } from '../../shared/hooks/use-permission';
import {
  createSystemApi,
  type DepartmentItem,
  type UserDraft,
  type UserItem,
  type UserPatch,
} from './api/system-api';
import './system.css';

type SearchFields = { username?: string; phonenumber?: string; status?: number; dept_id?: number };
type UserFormValues = Omit<UserDraft, 'password'> & { password?: string; status?: number };
type PasswordFormValues = { password: string };

const pageSize = 10;

const initialColumns = [
  { key: 'id', label: '用户编号', visible: true },
  { key: 'username', label: '用户名称', visible: true },
  { key: 'display_name', label: '用户昵称', visible: true },
  { key: 'dept_name', label: '部门', visible: true },
  { key: 'phone', label: '手机号码', visible: true },
  { key: 'status', label: '状态', visible: true },
  { key: 'created_at', label: '创建时间', visible: true },
];

export function UsersPage() {
  const runtime = useAppRuntime();
  const api = createSystemApi(runtime.apiClient);
  const queryClient = useQueryClient();
  const [messageApi, messageContext] = message.useMessage();
  const [queryForm] = Form.useForm<SearchFields>();
  const [form] = Form.useForm<UserFormValues>();
  const [passwordForm] = Form.useForm<PasswordFormValues>();
  const importInputRef = useRef<HTMLInputElement>(null);
  const [filters, setFilters] = useState<SearchFields>({});
  const [page, setPage] = useState(1);
  const [showSearch, setShowSearch] = useState(true);
  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([]);
  const [editing, setEditing] = useState<UserItem | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [resetUser, setResetUser] = useState<UserItem | null>(null);
  const [statusTarget, setStatusTarget] = useState<{ id: number; name: string; status: number } | null>(null);
  const { columns: columnConfig, visibleKeys, setVisibleKeys } = useRuoyiColumns(initialColumns);
  const canAdd = useCan('system:user:add');
  const canEdit = useCan('system:user:edit');
  const canDelete = useCan('system:user:remove');
  const canReset = useCan('system:user:resetPwd');
  const canImport = useCan('system:user:import');
  const canExport = useCan('system:user:export');
  const canListRoles = useCan('system:role:list');
  const canListDepartments = useCan('system:dept:list');
  const query = useQuery({
    queryKey: ['system', 'users', page, filters],
    queryFn: () => api.listUsers({ page, page_size: pageSize, ...filters }),
  });
  const rolesQuery = useQuery({
    queryKey: ['system', 'roles', 'form-options'],
    queryFn: () => api.listRoles({ page: 1, page_size: 100 }),
    enabled: modalOpen && canListRoles,
  });
  const departmentsQuery = useQuery({
    queryKey: ['system', 'departments'],
    queryFn: () => api.listDepartments(),
    enabled: canListDepartments,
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
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['system', 'users'] });
    },
    onError: () => messageApi.error('保存失败，请检查服务连接或输入内容。'),
  });
  const deleteMutation = useMutation({
    mutationFn: (userIds: number[]) => api.deleteUsers(userIds),
    onSuccess: () => {
      messageApi.success('用户已删除');
      setSelectedUserIds([]);
      queryClient.invalidateQueries({ queryKey: ['system', 'users'] });
    },
    onError: () => messageApi.error('删除失败，请稍后重试。'),
  });
  const statusMutation = useMutation({
    mutationFn: ({ userId, status }: { userId: number; status: number }) => api.changeUserStatus(userId, status),
    onSuccess: () => {
      messageApi.success('用户状态已更新');
      setStatusTarget(null);
      queryClient.invalidateQueries({ queryKey: ['system', 'users'] });
    },
    onError: () => {
      messageApi.error('状态修改失败，请稍后重试。');
      queryClient.invalidateQueries({ queryKey: ['system', 'users'] });
    },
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
  const importMutation = useMutation({
    mutationFn: (file: File) => api.importUsers(file),
    onSuccess: () => {
      messageApi.success('用户已导入');
      queryClient.invalidateQueries({ queryKey: ['system', 'users'] });
    },
    onError: () => messageApi.error('导入失败，请检查模板内容。'),
  });
  const exportMutation = useMutation({
    mutationFn: () => api.exportUsers(filters),
    onSuccess: (blob) => saveDownloadedFile(blob, `users-${Date.now()}.xlsx`),
    onError: () => messageApi.error('导出失败，请稍后重试。'),
  });
  const templateMutation = useMutation({
    mutationFn: () => api.downloadUserImportTemplate(),
    onSuccess: (blob) => saveDownloadedFile(blob, 'user-import-template.xlsx'),
    onError: () => messageApi.error('模板下载失败。'),
  });

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    setModalOpen(true);
  };

  const openEdit = async (item: UserItem) => {
    const detail = await api.getUser(item.id);
    setEditing(detail);
    form.setFieldsValue({
      username: detail.username,
      display_name: detail.display_name,
      email: detail.email ?? undefined,
      phone: detail.phone ?? undefined,
      dept_id: detail.dept_id ?? undefined,
      role_ids: detail.role_ids,
      status: detail.status,
    });
    setModalOpen(true);
  };

  const allColumns: TableProps<UserItem>['columns'] = [
    { title: '用户编号', dataIndex: 'id', key: 'id', width: 90, align: 'center' },
    { title: '用户名称', dataIndex: 'username', key: 'username', ellipsis: true },
    { title: '用户昵称', dataIndex: 'display_name', key: 'display_name', ellipsis: true },
    { title: '部门', dataIndex: 'dept_name', key: 'dept_name', ellipsis: true, render: (value) => value || '未分配' },
    { title: '手机号码', dataIndex: 'phone', key: 'phone', width: 120, render: (value) => value || '—' },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 90,
      align: 'center',
      render: (value: number, item) => (
        <button
          type="button"
          role="switch"
          className={value === 1 ? 'system-status-switch system-status-switch--checked' : 'system-status-switch'}
          aria-checked={value === 1}
          disabled={!canEdit || statusMutation.isPending}
          aria-label={`${item.display_name}账号状态`}
          onClick={() => setStatusTarget({ id: item.id, name: item.display_name, status: value === 1 ? 0 : 1 })}
        >
          <span className="system-status-switch__label">{value === 1 ? '正常' : '停用'}</span>
        </button>
      ),
    },
    { title: '创建时间', dataIndex: 'created_at', key: 'created_at', width: 170 },
    {
      title: '操作',
      key: 'actions',
      fixed: 'right',
      width: 148,
      render: (_, item) => (
        <Space size="small">
          {canEdit ? <Button type="link" icon={<EditOutlined />} title="编辑用户" aria-label={`编辑${item.display_name}`} onClick={() => void openEdit(item)} /> : null}
          {canReset ? <Button type="link" icon={<KeyOutlined />} title="重置密码" aria-label={`重置${item.display_name}的密码`} onClick={() => { setResetUser(item); passwordForm.resetFields(); }} /> : null}
          {canDelete ? <Popconfirm title="删除用户" description={`确定删除“${item.display_name}”吗？删除后账号将不能登录。`} okText="删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => deleteMutation.mutateAsync([item.id])}><Button type="link" danger icon={<DeleteOutlined />} title="删除用户" aria-label={`删除${item.display_name}`} /></Popconfirm> : null}
        </Space>
      ),
    },
  ];
  const columns = allColumns.filter((column) => column.key === 'actions' || visibleKeys.has(String(column.key)));

  const selectedUser = query.data?.items.find((item) => item.id === selectedUserIds[0]);

  return (
    <PermissionGuard permission="system:user:list">
      {messageContext}
      <RuoyiPage
        title="用户管理"
        description="维护工作账号、所属部门和角色，管理账号状态与访问权限。"
        error={query.isError ? '数据加载失败，请检查连接后重试。' : undefined}
        onRetry={() => { void query.refetch(); }}
        selectedCount={selectedUserIds.length}
        showSearch={showSearch}
        search={
            <Form<SearchFields>
              form={queryForm}
              layout="inline"
              onFinish={(values) => { setPage(1); setFilters(values); }}
            >
              <Form.Item label="用户名称" name="username"><Input allowClear placeholder="请输入用户名称" prefix={<SearchOutlined />} /></Form.Item>
              <Form.Item label="手机号码" name="phonenumber"><Input allowClear placeholder="请输入手机号码" /></Form.Item>
              <Form.Item label="状态" name="status"><Select aria-label="用户状态" allowClear placeholder="用户状态" options={[{ label: '正常', value: 1 }, { label: '停用', value: 0 }]} /></Form.Item>
              <Form.Item>
                <Space size={8}>
                  <Button htmlType="submit" icon={<SearchOutlined />} size="small">搜索</Button>
                  <Button size="small" onClick={() => { queryForm.resetFields(); setPage(1); setFilters({}); }}>重置</Button>
                </Space>
              </Form.Item>
            </Form>
        }
        actions={
          <>
            {canAdd ? <Button type="primary" icon={<PlusOutlined />} size="small" onClick={openCreate}>新增</Button> : null}
            {canEdit ? <Button icon={<EditOutlined />} size="small" disabled={selectedUserIds.length !== 1 || !selectedUser} onClick={() => selectedUser && void openEdit(selectedUser)}>修改</Button> : null}
            {canDelete ? <Popconfirm title="删除用户" description={`确定删除选中的 ${selectedUserIds.length} 个用户吗？`} okText="删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => selectedUserIds.length > 0 && deleteMutation.mutateAsync(selectedUserIds)}><Button danger icon={<DeleteOutlined />} size="small" disabled={selectedUserIds.length === 0}>删除</Button></Popconfirm> : null}
            {canImport ? <><input ref={importInputRef} className="system-page__file-input" type="file" accept=".xlsx,.xls" aria-label="选择用户导入文件" onChange={(event) => { const file = event.target.files?.[0]; if (file) importMutation.mutate(file); event.target.value = ''; }} /><Button icon={<UploadOutlined />} loading={importMutation.isPending} size="small" onClick={() => importInputRef.current?.click()}>导入</Button><Button icon={<DownloadOutlined />} loading={templateMutation.isPending} size="small" onClick={() => templateMutation.mutate()}>模板</Button></> : null}
            {canExport ? <Button icon={<DownloadOutlined />} loading={exportMutation.isPending} size="small" onClick={() => exportMutation.mutate()}>导出</Button> : null}
          </>
        }
        rightToolbar={<RuoyiRightToolbar showSearch={showSearch} onToggleSearch={() => setShowSearch((value) => !value)} onRefresh={() => query.refetch()} columns={columnConfig} visibleKeys={visibleKeys} onVisibleKeysChange={setVisibleKeys} />}
      >
        
        <Table<UserItem>
          rowKey="id"
          columns={columns}
          dataSource={query.data?.items ?? []}
          loading={query.isLoading || query.isFetching}
          locale={{ emptyText: '暂无用户数据' }}
          rowSelection={{ columnWidth: 48, getCheckboxProps: (record) => ({ name: 'row-selection', 'aria-label': `选择 ${record.display_name}` }), selectedRowKeys: selectedUserIds, onChange: (keys) => setSelectedUserIds(keys.map(Number)) }}
          pagination={{ current: page, pageSize: query.data?.page_size ?? pageSize, total: query.data?.total ?? 0, showSizeChanger: false, onChange: setPage }}
          scroll={{ x: 980 }}
        />
      </RuoyiPage>
      <Modal className="ruoyi-dialog"
        title={editing ? '编辑用户' : '新建用户'}
        open={modalOpen}
        width={680}
        destroyOnHidden
        forceRender
        okText="确定"
        cancelText="取消"
        confirmLoading={saveMutation.isPending}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
      >
        <Form<UserFormValues> className="ruoyi-dialog-form" form={form} layout="vertical" onFinish={(values) => saveMutation.mutate(values)}>
          <h3 className="ruoyi-dialog__section-title">账号信息</h3>
          <Form.Item name="username" label="登录账号" rules={[{ required: true, message: '请输入登录账号' }]}><Input disabled={Boolean(editing)} maxLength={64} /></Form.Item>
          {!editing ? <Form.Item name="password" label="初始密码" rules={[{ required: true, min: 8, message: '密码至少 8 位' }]}><Input.Password maxLength={256} /></Form.Item> : null}
          <Form.Item name="display_name" label="姓名" rules={[{ required: true, message: '请输入姓名' }]}><Input maxLength={128} /></Form.Item>
          <Space size="large" className="system-form-row" wrap>
            <Form.Item name="email" label="邮箱"><Input maxLength={128} /></Form.Item>
            <Form.Item name="phone" label="手机号"><Input maxLength={32} /></Form.Item>
          </Space>
          <h3 className="ruoyi-dialog__section-title">组织与权限</h3>
          <Form.Item name="dept_id" label="所属部门"><Select allowClear placeholder="请选择部门" options={flattenDepartments(departmentsQuery.data ?? []).map((dept) => ({ label: dept.dept_name, value: dept.id }))} loading={departmentsQuery.isLoading} /></Form.Item>
          <Form.Item name="role_ids" label="角色"><Select mode="multiple" placeholder="请选择角色" options={(rolesQuery.data?.items ?? []).map((role) => ({ label: role.role_name, value: role.id }))} loading={rolesQuery.isLoading} /></Form.Item>
          {editing ? <Form.Item name="status" label="账号状态"><Select options={[{ label: '正常', value: 1 }, { label: '停用', value: 0 }]} /></Form.Item> : null}
        </Form>
      </Modal>
      <Modal className="ruoyi-dialog"
        title={`重置${resetUser?.display_name ?? ''}的密码`}
        open={Boolean(resetUser)}
        destroyOnHidden
        forceRender
        onCancel={() => setResetUser(null)}
        okText="确认重置"
        cancelText="取消"
        confirmLoading={resetMutation.isPending}
        onOk={() => passwordForm.submit()}
      >
        <Form<PasswordFormValues> className="ruoyi-dialog-form" form={passwordForm} layout="vertical" onFinish={(values) => resetUser && resetMutation.mutate({ userId: resetUser.id, password: values.password })}>
          <Form.Item name="password" label="新密码" rules={[{ required: true, min: 8, message: '密码至少 8 位' }]}><Input.Password maxLength={256} /></Form.Item>
        </Form>
      </Modal>
      <Modal className="ruoyi-dialog"
        title="状态修改"
        open={Boolean(statusTarget)}
        okText="确定"
        cancelText="取消"
        confirmLoading={statusMutation.isPending}
        okButtonProps={{ danger: statusTarget?.status === 0 }}
        onCancel={() => setStatusTarget(null)}
        onOk={() => statusTarget && statusMutation.mutateAsync({ userId: statusTarget.id, status: statusTarget.status })}
      >
        确认要{statusTarget?.status === 1 ? '启用' : '停用'}“{statusTarget?.name ?? ''}”用户吗？
      </Modal>
    </PermissionGuard>
  );
}

function flattenDepartments(nodes: DepartmentItem[]): DepartmentItem[] {
  return nodes.flatMap((node) => [node, ...flattenDepartments(node.children ?? [])]);
}
