import {
  ApartmentOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  PlusOutlined,
  SearchOutlined,
  TeamOutlined,
  UserAddOutlined,
  UserDeleteOutlined,
} from '@ant-design/icons';
import { Button, Form, Input, Modal, Popconfirm, Select, Space, Table, Tree, message } from 'antd';
import type { TableProps } from 'antd';
import type { DataNode } from 'antd/es/tree';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { saveDownloadedFile } from '../../shared/api/download-file';
import { PermissionGuard } from '../../shared/components/permission-guard/PermissionGuard';
import { RuoyiPage, RuoyiRightToolbar, useRuoyiColumns } from '../../shared/components/ruoyi-page/RuoyiPage';
import { useAppRuntime } from '../../shared/hooks/use-app-runtime';
import { useCan } from '../../shared/hooks/use-permission';
import { createSystemApi, type DepartmentTreeNode, type MenuItem, type RoleDraft, type RoleItem, type RolePatch, type UserItem } from './api/system-api';
import './system.css';

type SearchFields = { role_name?: string; role_key?: string; status?: number };
type UserSearchFields = { username?: string; phonenumber?: string };
type RoleFormValues = RoleDraft;
type DataScopeFormValues = { data_scope: string };

const pageSize = 10;

const initialColumns = [
  { key: 'id', label: '角色编号', visible: true },
  { key: 'role_name', label: '角色名称', visible: true },
  { key: 'role_key', label: '权限字符', visible: true },
  { key: 'role_sort', label: '显示顺序', visible: true },
  { key: 'status', label: '状态', visible: true },
  { key: 'data_scope', label: '数据范围', visible: true },
  { key: 'remark', label: '备注', visible: true },
];

export function RolesPage() {
  const runtime = useAppRuntime();
  const api = createSystemApi(runtime.apiClient);
  const queryClient = useQueryClient();
  const [messageApi, messageContext] = message.useMessage();
  const [queryForm] = Form.useForm<SearchFields>();
  const [authUserForm] = Form.useForm<UserSearchFields>();
  const [selectUserForm] = Form.useForm<UserSearchFields>();
  const [form] = Form.useForm<RoleFormValues>();
  const [scopeForm] = Form.useForm<DataScopeFormValues>();
  const [filters, setFilters] = useState<SearchFields>({});
  const [page, setPage] = useState(1);
  const [showSearch, setShowSearch] = useState(true);
  const [selectedRoleIds, setSelectedRoleIds] = useState<number[]>([]);
  const [editing, setEditing] = useState<RoleItem | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedMenuIds, setSelectedMenuIds] = useState<number[]>([]);
  const [halfCheckedMenuIds, setHalfCheckedMenuIds] = useState<number[]>([]);
  const [scopeRole, setScopeRole] = useState<RoleItem | null>(null);
  const [departmentTree, setDepartmentTree] = useState<DepartmentTreeNode[]>([]);
  const [selectedDepartmentIds, setSelectedDepartmentIds] = useState<number[]>([]);
  const [statusTarget, setStatusTarget] = useState<{ id: number; name: string; status: number } | null>(null);
  const [authRole, setAuthRole] = useState<RoleItem | null>(null);
  const [authUserPage, setAuthUserPage] = useState(1);
  const [authUserFilters, setAuthUserFilters] = useState<UserSearchFields>({});
  const [selectedAuthUserIds, setSelectedAuthUserIds] = useState<number[]>([]);
  const [selectUserOpen, setSelectUserOpen] = useState(false);
  const [selectUserPage, setSelectUserPage] = useState(1);
  const [selectUserFilters, setSelectUserFilters] = useState<UserSearchFields>({});
  const [selectedUnassignedUserIds, setSelectedUnassignedUserIds] = useState<number[]>([]);
  const scopeValue = Form.useWatch('data_scope', scopeForm);
  const { columns: columnConfig, visibleKeys, setVisibleKeys } = useRuoyiColumns(initialColumns);
  const canAdd = useCan('system:role:add');
  const canEdit = useCan('system:role:edit');
  const canDelete = useCan('system:role:remove');
  const canQuery = useCan('system:role:query');
  const canExport = useCan('system:role:export');
  const canListMenus = useCan('system:menu:list');
  const query = useQuery({
    queryKey: ['system', 'roles', page, filters],
    queryFn: () => api.listRoles({ page, page_size: pageSize, ...filters }),
  });
  const menusQuery = useQuery({
    queryKey: ['system', 'menus'],
    queryFn: () => api.listMenus(),
    enabled: modalOpen && canListMenus,
  });
  const allocatedUsersQuery = useQuery({
    queryKey: ['system', 'roles', authRole?.id, 'allocated-users', authUserPage, authUserFilters],
    queryFn: () => api.listAllocatedRoleUsers(authRole!.id, { page: authUserPage, page_size: pageSize, ...authUserFilters }),
    enabled: Boolean(authRole),
  });
  const unallocatedUsersQuery = useQuery({
    queryKey: ['system', 'roles', authRole?.id, 'unallocated-users', selectUserPage, selectUserFilters],
    queryFn: () => api.listUnallocatedRoleUsers(authRole!.id, { page: selectUserPage, page_size: pageSize, ...selectUserFilters }),
    enabled: Boolean(authRole) && selectUserOpen,
  });
  const saveMutation = useMutation({
    mutationFn: (values: RoleFormValues) => editing
      ? api.updateRole(editing.id, { ...values, menu_ids: uniqueIds([...selectedMenuIds, ...halfCheckedMenuIds]) } as RolePatch)
      : api.createRole({ ...values, menu_ids: uniqueIds([...selectedMenuIds, ...halfCheckedMenuIds]) }),
    onSuccess: () => {
      messageApi.success(editing ? '角色已更新' : '角色已创建');
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['system', 'roles'] });
    },
    onError: () => messageApi.error('保存失败，请检查服务连接或输入内容。'),
  });
  const deleteMutation = useMutation({
    mutationFn: (roleIds: number[]) => api.deleteRoles(roleIds),
    onSuccess: () => {
      messageApi.success('角色已删除');
      setSelectedRoleIds([]);
      queryClient.invalidateQueries({ queryKey: ['system', 'roles'] });
    },
    onError: () => messageApi.error('删除失败，请稍后重试。'),
  });
  const statusMutation = useMutation({
    mutationFn: ({ roleId, status }: { roleId: number; status: number }) => api.changeRoleStatus(roleId, status),
    onSuccess: () => {
      messageApi.success('角色状态已更新');
      setStatusTarget(null);
      queryClient.invalidateQueries({ queryKey: ['system', 'roles'] });
    },
    onError: () => {
      messageApi.error('状态修改失败，请稍后重试。');
      queryClient.invalidateQueries({ queryKey: ['system', 'roles'] });
    },
  });
  const scopeMutation = useMutation({
    mutationFn: (values: DataScopeFormValues) => api.updateRoleDataScope(
      scopeRole!.id,
      values.data_scope,
      values.data_scope === '2' ? selectedDepartmentIds : [],
    ),
    onSuccess: () => {
      messageApi.success('数据权限已更新');
      setScopeRole(null);
      queryClient.invalidateQueries({ queryKey: ['system', 'roles'] });
    },
    onError: () => messageApi.error('数据权限更新失败。'),
  });
  const assignUsersMutation = useMutation({
    mutationFn: (userIds: number[]) => api.assignRoleUsers(authRole!.id, userIds),
    onSuccess: () => {
      messageApi.success('用户授权已保存');
      setSelectUserOpen(false);
      setSelectedUnassignedUserIds([]);
      queryClient.invalidateQueries({ queryKey: ['system', 'roles', authRole?.id, 'allocated-users'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'roles', authRole?.id, 'unallocated-users'] });
    },
    onError: () => messageApi.error('用户授权失败，请稍后重试。'),
  });
  const cancelUsersMutation = useMutation({
    mutationFn: (userIds: number[]) => userIds.length === 1
      ? api.cancelRoleUser(authRole!.id, userIds[0])
      : api.cancelRoleUsers(authRole!.id, userIds),
    onSuccess: () => {
      messageApi.success('用户授权已取消');
      setSelectedAuthUserIds([]);
      queryClient.invalidateQueries({ queryKey: ['system', 'roles', authRole?.id, 'allocated-users'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'roles', authRole?.id, 'unallocated-users'] });
    },
    onError: () => messageApi.error('取消授权失败，请稍后重试。'),
  });
  const exportMutation = useMutation({
    mutationFn: () => api.exportRoles(filters),
    onSuccess: (blob) => saveDownloadedFile(blob, `roles-${Date.now()}.xlsx`),
    onError: () => messageApi.error('导出失败，请稍后重试。'),
  });

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ data_scope: '1', role_sort: 1, status: 1 });
    setSelectedMenuIds([]);
    setHalfCheckedMenuIds([]);
    setModalOpen(true);
  };

  const openEdit = async (item: RoleItem) => {
    const detail = await api.getRole(item.id);
    setEditing(detail);
    form.setFieldsValue({
      role_key: detail.role_key,
      role_name: detail.role_name,
      role_sort: detail.role_sort,
      data_scope: detail.data_scope,
      status: detail.status,
      remark: detail.remark ?? undefined,
    });
    setSelectedMenuIds(detail.menu_ids);
    setHalfCheckedMenuIds([]);
    setModalOpen(true);
  };

  const openDataScope = async (item: RoleItem) => {
    const result = await api.getRoleDataScope(item.id);
    setScopeRole(item);
    setDepartmentTree(result.departments);
    setSelectedDepartmentIds(result.checkedKeys);
    scopeForm.setFieldsValue({ data_scope: item.data_scope });
  };

  const openAuthUsers = (item: RoleItem) => {
    setAuthRole(item);
    setAuthUserPage(1);
    setAuthUserFilters({});
    setSelectedAuthUserIds([]);
    authUserForm.resetFields();
  };

  const openSelectUsers = () => {
    setSelectUserOpen(true);
    setSelectUserPage(1);
    setSelectUserFilters({});
    setSelectedUnassignedUserIds([]);
    selectUserForm.resetFields();
  };

  const allColumns: TableProps<RoleItem>['columns'] = [
    { title: '角色编号', dataIndex: 'id', key: 'id', width: 90, align: 'center' },
    { title: '角色名称', dataIndex: 'role_name', key: 'role_name', ellipsis: true },
    { title: '权限字符', dataIndex: 'role_key', key: 'role_key', ellipsis: true },
    { title: '显示顺序', dataIndex: 'role_sort', key: 'role_sort', width: 100, align: 'center' },
    { title: '数据范围', dataIndex: 'data_scope', key: 'data_scope', render: (value) => dataScopeLabel[value] ?? value },
    { title: '备注', dataIndex: 'remark', key: 'remark', render: (value) => value || '无' },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      align: 'center',
      render: (value: number, item) => (
        <button
          type="button"
          role="switch"
          className={value === 1 ? 'system-status-switch system-status-switch--checked' : 'system-status-switch'}
          aria-checked={value === 1}
          disabled={!canEdit || statusMutation.isPending}
          aria-label={`${item.role_name}角色状态`}
          onClick={() => setStatusTarget({ id: item.id, name: item.role_name, status: value === 1 ? 0 : 1 })}
        >
          <span className="system-status-switch__label">{value === 1 ? '正常' : '停用'}</span>
        </button>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      fixed: 'right',
      width: 204,
      render: (_, item) => (
        <Space size="small">
          {canEdit ? <Button type="link" icon={<EditOutlined />} title="编辑角色" aria-label={`编辑${item.role_name}`} onClick={() => void openEdit(item)} /> : null}
          {canEdit && canQuery ? <Button type="link" icon={<ApartmentOutlined />} title="数据权限" aria-label={`设置${item.role_name}的数据权限`} onClick={() => void openDataScope(item)} /> : null}
          {canEdit ? <Button type="link" icon={<TeamOutlined />} title="用户授权" aria-label={`给${item.role_name}分配用户`} onClick={() => openAuthUsers(item)} /> : null}
          {canDelete ? <Popconfirm title="删除角色" description={`确定删除“${item.role_name}”吗？删除后关联用户将失去该角色。`} okText="删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => deleteMutation.mutateAsync([item.id])}><Button type="link" danger icon={<DeleteOutlined />} title="删除角色" aria-label={`删除${item.role_name}`} /></Popconfirm> : null}
        </Space>
      ),
    },
  ];
  const columns = allColumns.filter((column) => column.key === 'actions' || visibleKeys.has(String(column.key)));

  const selectedRole = query.data?.items.find((item) => item.id === selectedRoleIds[0]);
  const authUserColumns: TableProps<UserItem>['columns'] = [
    { title: '用户名称', dataIndex: 'username', key: 'username', ellipsis: true },
    { title: '用户昵称', dataIndex: 'display_name', key: 'display_name', ellipsis: true },
    { title: '部门', dataIndex: 'dept_name', key: 'dept_name', ellipsis: true, render: (value) => value || '—' },
    { title: '手机号码', dataIndex: 'phone', key: 'phone', width: 140, render: (value) => value || '—' },
    { title: '状态', dataIndex: 'status', key: 'status', width: 90, align: 'center', render: (value: number) => <span className={value === 1 ? 'system-status-badge system-status-badge--active' : 'system-status-badge'}>{value === 1 ? '正常' : '停用'}</span> },
    { title: '创建时间', dataIndex: 'created_at', key: 'created_at', width: 170 },
    {
      title: '操作',
      key: 'actions',
      fixed: 'right',
      width: 90,
      align: 'center',
      render: (_, item) => canEdit ? (
        <Popconfirm title="取消授权" description={`确定取消“${item.display_name}”的该角色吗？`} okText="确定" cancelText="取消" onConfirm={() => cancelUsersMutation.mutateAsync([item.id])}>
          <Button type="link" danger icon={<UserDeleteOutlined />} title="取消授权" aria-label={`取消${item.display_name}授权`} />
        </Popconfirm>
      ) : null,
    },
  ];
  const selectUserColumns: TableProps<UserItem>['columns'] = [
    { title: '用户名称', dataIndex: 'username', key: 'username', ellipsis: true },
    { title: '用户昵称', dataIndex: 'display_name', key: 'display_name', ellipsis: true },
    { title: '部门', dataIndex: 'dept_name', key: 'dept_name', ellipsis: true, render: (value) => value || '—' },
    { title: '手机号码', dataIndex: 'phone', key: 'phone', width: 140, render: (value) => value || '—' },
    { title: '状态', dataIndex: 'status', key: 'status', width: 90, align: 'center', render: (value: number) => <span className={value === 1 ? 'system-status-badge system-status-badge--active' : 'system-status-badge'}>{value === 1 ? '正常' : '停用'}</span> },
  ];

  return (
    <PermissionGuard permission="system:role:list">
      {messageContext}
      <RuoyiPage
        title="角色管理"
        description="配置角色权限、数据范围和成员授权，让职责与访问范围保持一致。"
        error={query.isError ? '数据加载失败，请检查连接后重试。' : undefined}
        onRetry={() => { void query.refetch(); }}
        selectedCount={selectedRoleIds.length}
        showSearch={showSearch}
        search={
        <Form<SearchFields>
          form={queryForm}
          layout="inline"
          onFinish={(values) => { setPage(1); setFilters(values); }}
        >
          <Form.Item label="角色名称" name="role_name"><Input allowClear placeholder="请输入角色名称" prefix={<SearchOutlined />} /></Form.Item>
          <Form.Item label="权限字符" name="role_key"><Input allowClear placeholder="请输入权限字符" /></Form.Item>
          <Form.Item label="状态" name="status"><Select allowClear placeholder="角色状态" options={[{ label: '正常', value: 1 }, { label: '停用', value: 0 }]} /></Form.Item>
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
            {canEdit ? <Button icon={<EditOutlined />} size="small" disabled={selectedRoleIds.length !== 1 || !selectedRole} onClick={() => selectedRole && void openEdit(selectedRole)}>修改</Button> : null}
            {canDelete ? <Popconfirm title="删除角色" description={`确定删除选中的 ${selectedRoleIds.length} 个角色吗？`} okText="删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => selectedRoleIds.length > 0 && deleteMutation.mutateAsync(selectedRoleIds)}><Button danger icon={<DeleteOutlined />} size="small" disabled={selectedRoleIds.length === 0}>删除</Button></Popconfirm> : null}
            {canExport ? <Button icon={<DownloadOutlined />} loading={exportMutation.isPending} size="small" onClick={() => exportMutation.mutate()}>导出</Button> : null}
          </>
        }
        rightToolbar={<RuoyiRightToolbar showSearch={showSearch} onToggleSearch={() => setShowSearch((value) => !value)} onRefresh={() => query.refetch()} columns={columnConfig} visibleKeys={visibleKeys} onVisibleKeysChange={setVisibleKeys} />}
      >
        
        <Table<RoleItem>
          rowKey="id"
          columns={columns}
          dataSource={query.data?.items ?? []}
          loading={query.isLoading || query.isFetching}
          locale={{ emptyText: '暂无角色数据' }}
          rowSelection={{ columnWidth: 48, getCheckboxProps: (record) => ({ name: 'row-selection', 'aria-label': `选择 ${record.role_name}` }), selectedRowKeys: selectedRoleIds, onChange: (keys) => setSelectedRoleIds(keys.map(Number)) }}
          pagination={{ current: page, pageSize: query.data?.page_size ?? pageSize, total: query.data?.total ?? 0, showSizeChanger: false, onChange: setPage }}
          scroll={{ x: 720 }}
        />
      </RuoyiPage>
      <Modal className="ruoyi-dialog"
        title={editing ? '编辑角色' : '新建角色'}
        open={modalOpen}
        width={620}
        destroyOnHidden
        forceRender
        okText="确定"
        cancelText="取消"
        confirmLoading={saveMutation.isPending}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
      >
        <Form<RoleFormValues> className="ruoyi-dialog-form" form={form} layout="vertical" onFinish={(values) => saveMutation.mutate(values)}>
          <Form.Item name="role_key" label="角色标识" rules={[{ required: true, message: '请输入角色标识' }]}><Input disabled={Boolean(editing)} maxLength={64} placeholder="例如 system-admin" /></Form.Item>
          <Form.Item name="role_name" label="角色名称" rules={[{ required: true, message: '请输入角色名称' }]}><Input maxLength={128} /></Form.Item>
          <Form.Item name="role_sort" label="显示顺序" rules={[{ required: true, message: '请输入显示顺序' }]}><Input type="number" min={1} max={9999} /></Form.Item>
          <Form.Item name="status" label="状态"><Select options={[{ label: '正常', value: 1 }, { label: '停用', value: 0 }]} /></Form.Item>
          <Form.Item name="remark" label="备注"><Input.TextArea rows={4} maxLength={500} showCount /></Form.Item>
          <Form.Item label="菜单权限">
            <Tree className="system-permission-tree"
              checkable
              defaultExpandAll
              checkedKeys={selectedMenuIds}
              onCheck={(keys, info) => {
                setSelectedMenuIds((Array.isArray(keys) ? keys : keys.checked).map(Number));
                setHalfCheckedMenuIds((info.halfCheckedKeys ?? []).map(Number));
              }}
              treeData={(menusQuery.data ?? []).map(toMenuTreeNode)}
            />
          </Form.Item>
        </Form>
      </Modal>
      <Modal className="ruoyi-dialog"
        title={scopeRole ? `${scopeRole.role_name} · 数据权限` : '数据权限'}
        open={Boolean(scopeRole)}
        width={620}
        destroyOnHidden
        forceRender
        okText="确定"
        cancelText="取消"
        confirmLoading={scopeMutation.isPending}
        onCancel={() => setScopeRole(null)}
        onOk={() => scopeForm.submit()}
      >
        <Form<DataScopeFormValues> className="ruoyi-dialog-form" form={scopeForm} layout="vertical" onFinish={(values) => scopeMutation.mutate(values)}>
          <Form.Item name="data_scope" label="数据范围" rules={[{ required: true }]}>
            <Select options={Object.entries(dataScopeLabel).map(([value, label]) => ({ value, label }))} />
          </Form.Item>
          {scopeValue === '2' ? <Form.Item label="部门范围">
            <Tree className="system-permission-tree"
              checkable
              defaultExpandAll
              checkedKeys={selectedDepartmentIds}
              onCheck={(keys) => setSelectedDepartmentIds((Array.isArray(keys) ? keys : keys.checked).map(Number))}
              treeData={departmentTree.map(toDepartmentTreeNode)}
            />
          </Form.Item> : null}
        </Form>
      </Modal>
      <Modal className="ruoyi-dialog"
        title={authRole ? `${authRole.role_name} · 分配用户` : '分配用户'}
        open={Boolean(authRole)}
        width={960}
        footer={null}
        destroyOnHidden
        forceRender
        onCancel={() => {
          setAuthRole(null);
          setSelectUserOpen(false);
          setSelectedAuthUserIds([]);
          setSelectedUnassignedUserIds([]);
        }}
      >
        <div className="system-auth-user-panel">
          <Form<UserSearchFields>
            form={authUserForm}
            layout="inline"
            onFinish={(values) => {
              setAuthUserPage(1);
              setAuthUserFilters(values);
            }}
          >
            <Form.Item label="用户名称" name="username"><Input allowClear placeholder="请输入用户名称" prefix={<SearchOutlined />} /></Form.Item>
            <Form.Item label="手机号码" name="phonenumber"><Input allowClear placeholder="请输入手机号码" /></Form.Item>
            <Form.Item>
              <Space size={8}>
                <Button htmlType="submit" icon={<SearchOutlined />} size="small">搜索</Button>
                <Button size="small" onClick={() => { authUserForm.resetFields(); setAuthUserPage(1); setAuthUserFilters({}); }}>重置</Button>
              </Space>
            </Form.Item>
          </Form>
          <Space size={8} className="system-auth-user-actions">
            {canEdit ? <Button type="primary" icon={<UserAddOutlined />} size="small" onClick={openSelectUsers}>添加用户</Button> : null}
            {canEdit ? (
              <Popconfirm title="批量取消授权" description={`确定取消选中的 ${selectedAuthUserIds.length} 个用户授权吗？`} okText="确定" cancelText="取消" disabled={selectedAuthUserIds.length === 0} onConfirm={() => selectedAuthUserIds.length > 0 && cancelUsersMutation.mutateAsync(selectedAuthUserIds)}>
                <Button danger icon={<UserDeleteOutlined />} size="small" disabled={selectedAuthUserIds.length === 0 || cancelUsersMutation.isPending}>批量取消</Button>
              </Popconfirm>
            ) : null}
          </Space>
          <Table<UserItem>
            rowKey="id"
            columns={authUserColumns}
            dataSource={allocatedUsersQuery.data?.items ?? []}
            loading={allocatedUsersQuery.isLoading || allocatedUsersQuery.isFetching || cancelUsersMutation.isPending}
            locale={{ emptyText: '暂无已分配用户' }}
            rowSelection={{ columnWidth: 48, getCheckboxProps: (record) => ({ name: 'row-selection', 'aria-label': `选择 ${record.display_name}` }), selectedRowKeys: selectedAuthUserIds, onChange: (keys) => setSelectedAuthUserIds(keys.map(Number)) }}
            pagination={{ current: authUserPage, pageSize: allocatedUsersQuery.data?.page_size ?? pageSize, total: allocatedUsersQuery.data?.total ?? 0, showSizeChanger: false, onChange: setAuthUserPage }}
            scroll={{ x: 840 }}
          />
        </div>
      </Modal>
      <Modal className="ruoyi-dialog"
        title={authRole ? `选择用户 · ${authRole.role_name}` : '选择用户'}
        open={selectUserOpen}
        width={860}
        destroyOnHidden
        forceRender
        okText="确定"
        cancelText="取消"
        confirmLoading={assignUsersMutation.isPending}
        okButtonProps={{ disabled: selectedUnassignedUserIds.length === 0 }}
        onCancel={() => setSelectUserOpen(false)}
        onOk={() => selectedUnassignedUserIds.length > 0 && assignUsersMutation.mutate(selectedUnassignedUserIds)}
      >
        <div className="system-auth-user-panel">
          <Form<UserSearchFields>
            form={selectUserForm}
            layout="inline"
            onFinish={(values) => {
              setSelectUserPage(1);
              setSelectUserFilters(values);
            }}
          >
            <Form.Item label="用户名称" name="username"><Input allowClear placeholder="请输入用户名称" prefix={<SearchOutlined />} /></Form.Item>
            <Form.Item label="手机号码" name="phonenumber"><Input allowClear placeholder="请输入手机号码" /></Form.Item>
            <Form.Item>
              <Space size={8}>
                <Button htmlType="submit" icon={<SearchOutlined />} size="small">搜索</Button>
                <Button size="small" onClick={() => { selectUserForm.resetFields(); setSelectUserPage(1); setSelectUserFilters({}); }}>重置</Button>
              </Space>
            </Form.Item>
          </Form>
          <Table<UserItem>
            rowKey="id"
            columns={selectUserColumns}
            dataSource={unallocatedUsersQuery.data?.items ?? []}
            loading={unallocatedUsersQuery.isLoading || unallocatedUsersQuery.isFetching}
            locale={{ emptyText: '暂无可添加用户' }}
            rowSelection={{ columnWidth: 48, getCheckboxProps: (record) => ({ name: 'row-selection', 'aria-label': `选择 ${record.display_name}` }), selectedRowKeys: selectedUnassignedUserIds, onChange: (keys) => setSelectedUnassignedUserIds(keys.map(Number)) }}
            pagination={{ current: selectUserPage, pageSize: unallocatedUsersQuery.data?.page_size ?? pageSize, total: unallocatedUsersQuery.data?.total ?? 0, showSizeChanger: false, onChange: setSelectUserPage }}
            scroll={{ x: 720 }}
          />
        </div>
      </Modal>
      <Modal className="ruoyi-dialog"
        title="状态修改"
        open={Boolean(statusTarget)}
        okText="确定"
        cancelText="取消"
        confirmLoading={statusMutation.isPending}
        okButtonProps={{ danger: statusTarget?.status === 0 }}
        onCancel={() => setStatusTarget(null)}
        onOk={() => statusTarget && statusMutation.mutateAsync({ roleId: statusTarget.id, status: statusTarget.status })}
      >
        确认要{statusTarget?.status === 1 ? '启用' : '停用'}“{statusTarget?.name ?? ''}”角色吗？
      </Modal>
    </PermissionGuard>
  );
}

const dataScopeLabel: Record<string, string> = {
  '1': '全部数据',
  '2': '自定义数据',
  '3': '本部门数据',
  '4': '本部门及下级',
  '5': '仅本人数据',
};

function toMenuTreeNode(node: MenuItem): DataNode {
  return {
    key: node.id,
    title: node.permission ? `${node.menu_name} (${node.permission})` : node.menu_name,
    children: (node.children ?? []).map(toMenuTreeNode),
  };
}

function toDepartmentTreeNode(node: DepartmentTreeNode): DataNode {
  return { key: node.id, title: node.label, children: (node.children ?? []).map(toDepartmentTreeNode) };
}

function uniqueIds(values: number[]): number[] {
  return [...new Set(values)];
}
