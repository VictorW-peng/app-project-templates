import { DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { Button, Drawer, Empty, Form, Input, Popconfirm, Select, Space, Spin, Tree, Typography, message } from 'antd';
import type { DataNode } from 'antd/es/tree';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { DepartmentItem } from '../../generated/api/types.gen';
import { ErrorState } from '../../shared/components/error-state/ErrorState';
import { PermissionGuard } from '../../shared/components/permission-guard/PermissionGuard';
import { useAppRuntime } from '../../shared/hooks/use-app-runtime';
import { useCan } from '../../shared/hooks/use-permission';
import { createSystemApi, type DepartmentDraft, type DepartmentPatch } from './api/system-api';
import './system.css';

type DepartmentForm = DepartmentDraft;

export function DepartmentsPage() {
  const runtime = useAppRuntime();
  const api = createSystemApi(runtime.apiClient);
  const queryClient = useQueryClient();
  const [messageApi, messageContext] = message.useMessage();
  const [form] = Form.useForm<DepartmentForm>();
  const [editing, setEditing] = useState<DepartmentItem | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const canAdd = useCan('system:dept:add');
  const canEdit = useCan('system:dept:edit');
  const canDelete = useCan('system:dept:delete');
  const query = useQuery({ queryKey: ['system', 'departments'], queryFn: () => api.listDepartments() });
  const saveMutation = useMutation({
    mutationFn: (values: DepartmentForm) => editing ? api.updateDepartment(editing.id, values as DepartmentPatch) : api.createDepartment(values),
    onSuccess: () => { messageApi.success(editing ? '部门已更新' : '部门已创建'); setDrawerOpen(false); queryClient.invalidateQueries({ queryKey: ['system', 'departments'] }); },
    onError: () => messageApi.error('保存失败，请检查服务连接或输入内容。'),
  });
  const deleteMutation = useMutation({
    mutationFn: (deptId: number) => api.deleteDepartment(deptId),
    onSuccess: () => { messageApi.success('部门已删除'); queryClient.invalidateQueries({ queryKey: ['system', 'departments'] }); },
    onError: () => messageApi.error('删除失败，请确认部门下没有子部门或用户。'),
  });
  const openCreate = (parentId = 0) => { setEditing(null); form.resetFields(); form.setFieldsValue({ parent_id: parentId, order_num: 0, status: 1 }); setDrawerOpen(true); };
  const openEdit = (item: DepartmentItem) => { setEditing(item); form.setFieldsValue({ parent_id: item.parent_id, dept_name: item.dept_name, order_num: item.order_num, status: item.status }); setDrawerOpen(true); };

  return (
    <PermissionGuard permission="system:dept:list">
      {messageContext}
      <div className="system-page">
        <div className="system-page__toolbar"><div><Typography.Title level={2}>部门管理</Typography.Title><Typography.Text type="secondary">维护组织树和用户数据范围的基础关系。</Typography.Text></div><Space>{canAdd ? <Button type="primary" icon={<PlusOutlined />} onClick={() => openCreate()}>新建部门</Button> : null}<Button icon={<ReloadOutlined />} onClick={() => query.refetch()}>刷新</Button></Space></div>
        {query.isError ? <ErrorState title="部门数据加载失败" message="请检查服务连接后重试。" /> : null}
        {query.isLoading ? <div className="system-page__center"><Spin /></div> : null}
        {!query.isLoading && !query.isError && !query.data?.length ? <Empty description="暂无部门数据" /> : null}
        {query.data?.length ? <Tree showLine defaultExpandAll treeData={query.data.map((node) => toTreeNode(node, { canAdd, canEdit, canDelete, openCreate, openEdit, deleteDepartment: (id) => deleteMutation.mutateAsync(id) }))} /> : null}
      </div>
      <Drawer title={editing ? '编辑部门' : '新建部门'} open={drawerOpen} size="large" destroyOnHidden onClose={() => setDrawerOpen(false)} extra={<Button type="primary" loading={saveMutation.isPending} onClick={() => form.submit()}>保存</Button>}>
        <Form<DepartmentForm> form={form} layout="vertical" onFinish={(values) => saveMutation.mutate(values)}>
          <Form.Item name="dept_name" label="部门名称" rules={[{ required: true, message: '请输入部门名称' }]}><Input maxLength={128} /></Form.Item>
          <Form.Item name="parent_id" label="上级部门"><Select options={[{ label: '根部门', value: 0 }, ...flatten(query.data ?? []).map((item) => ({ label: item.dept_name, value: item.id }))]} /></Form.Item>
          <Space className="system-form-row" size="large"><Form.Item name="order_num" label="排序"><Input type="number" min={0} max={999999} /></Form.Item><Form.Item name="status" label="状态"><Select options={[{ label: '正常', value: 1 }, { label: '停用', value: 0 }]} /></Form.Item></Space>
        </Form>
      </Drawer>
    </PermissionGuard>
  );
}

function flatten(nodes: DepartmentItem[]): DepartmentItem[] { return nodes.flatMap((node) => [node, ...flatten(node.children ?? [])]); }
function toTreeNode(node: DepartmentItem, actions: { canAdd: boolean; canEdit: boolean; canDelete: boolean; openCreate: (id: number) => void; openEdit: (item: DepartmentItem) => void; deleteDepartment: (id: number) => Promise<void> }): DataNode {
  return { key: node.id, title: <Space className="system-tree-node"><span>{node.dept_name}{node.status === 1 ? '' : '（停用）'}</span>{actions.canAdd ? <Button type="link" size="small" icon={<PlusOutlined />} title="新增子部门" aria-label={`新增${node.dept_name}的子部门`} onClick={() => actions.openCreate(node.id)} /> : null}{actions.canEdit ? <Button type="link" size="small" icon={<EditOutlined />} title="编辑部门" aria-label={`编辑${node.dept_name}`} onClick={() => actions.openEdit(node)} /> : null}{actions.canDelete ? <Popconfirm title="删除部门" description={`确定删除“${node.dept_name}”吗？`} okText="删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => actions.deleteDepartment(node.id)}><Button type="link" danger size="small" icon={<DeleteOutlined />} title="删除部门" aria-label={`删除${node.dept_name}`} /></Popconfirm> : null}</Space>, children: (node.children ?? []).map((child) => toTreeNode(child, actions)) };
}
