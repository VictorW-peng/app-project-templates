import { DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { Button, Drawer, Empty, Form, Input, Popconfirm, Select, Space, Spin, Tag, Tree, Typography, message } from 'antd';
import type { DataNode } from 'antd/es/tree';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { MenuItem } from '../../generated/api/types.gen';
import { ErrorState } from '../../shared/components/error-state/ErrorState';
import { PermissionGuard } from '../../shared/components/permission-guard/PermissionGuard';
import { useAppRuntime } from '../../shared/hooks/use-app-runtime';
import { useCan } from '../../shared/hooks/use-permission';
import { createSystemApi, type MenuDraft, type MenuPatch } from './api/system-api';
import './system.css';

type MenuForm = MenuDraft;

export function MenusPage() {
  const runtime = useAppRuntime();
  const api = createSystemApi(runtime.apiClient);
  const queryClient = useQueryClient();
  const [messageApi, messageContext] = message.useMessage();
  const [form] = Form.useForm<MenuForm>();
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const canAdd = useCan('system:menu:add');
  const canEdit = useCan('system:menu:edit');
  const canDelete = useCan('system:menu:delete');
  const query = useQuery({ queryKey: ['system', 'menus'], queryFn: () => api.listMenus() });
  const saveMutation = useMutation({
    mutationFn: (values: MenuForm) => editing ? api.updateMenu(editing.id, values as MenuPatch) : api.createMenu(values),
    onSuccess: () => { messageApi.success(editing ? '菜单已更新' : '菜单已创建'); setDrawerOpen(false); queryClient.invalidateQueries({ queryKey: ['system', 'menus'] }); },
    onError: () => messageApi.error('保存失败，请检查服务连接或输入内容。'),
  });
  const deleteMutation = useMutation({
    mutationFn: (menuId: number) => api.deleteMenu(menuId),
    onSuccess: () => { messageApi.success('菜单已删除'); queryClient.invalidateQueries({ queryKey: ['system', 'menus'] }); },
    onError: () => messageApi.error('删除失败，请先处理子菜单或角色授权关系。'),
  });
  const openCreate = (parentId = 0) => { setEditing(null); form.resetFields(); form.setFieldsValue({ parent_id: parentId, menu_type: 'M', order_num: 0, visible: 1 }); setDrawerOpen(true); };
  const openEdit = (item: MenuItem) => { setEditing(item); form.setFieldsValue({ parent_id: item.parent_id, menu_name: item.menu_name, menu_type: item.menu_type, path: item.path ?? undefined, component: item.component ?? undefined, permission: item.permission ?? undefined, icon: item.icon ?? undefined, order_num: item.order_num, visible: item.visible }); setDrawerOpen(true); };

  return (
    <PermissionGuard permission="system:menu:list">
      {messageContext}
      <div className="system-page">
        <div className="system-page__toolbar"><div><Typography.Title level={2}>菜单权限</Typography.Title><Typography.Text type="secondary">维护目录、菜单和按钮权限标识。</Typography.Text></div><Space>{canAdd ? <Button type="primary" icon={<PlusOutlined />} onClick={() => openCreate()}>新建菜单</Button> : null}<Button icon={<ReloadOutlined />} onClick={() => query.refetch()}>刷新</Button></Space></div>
        {query.isError ? <ErrorState title="菜单数据加载失败" message="请检查服务连接后重试。" /> : null}
        {query.isLoading ? <div className="system-page__center"><Spin /></div> : null}
        {!query.isLoading && !query.isError && !query.data?.length ? <Empty description="暂无菜单数据" /> : null}
        {query.data?.length ? <Tree showLine defaultExpandAll treeData={query.data.map((node) => toTreeNode(node, { canAdd, canEdit, canDelete, openCreate, openEdit, deleteMenu: (id) => deleteMutation.mutateAsync(id) }))} /> : null}
      </div>
      <Drawer title={editing ? '编辑菜单' : '新建菜单'} open={drawerOpen} size="large" destroyOnHidden onClose={() => setDrawerOpen(false)} extra={<Button type="primary" loading={saveMutation.isPending} onClick={() => form.submit()}>保存</Button>}>
        <Form<MenuForm> form={form} layout="vertical" onFinish={(values) => saveMutation.mutate(values)}>
          <Form.Item name="menu_name" label="菜单名称" rules={[{ required: true, message: '请输入菜单名称' }]}><Input maxLength={128} /></Form.Item>
          <Space className="system-form-row" size="large"><Form.Item name="menu_type" label="类型" rules={[{ required: true, message: '请选择菜单类型' }]}><Select options={[{ label: '目录', value: 'C' }, { label: '菜单', value: 'M' }, { label: '按钮', value: 'F' }]} /></Form.Item><Form.Item name="visible" label="显示"><Select options={[{ label: '显示', value: 1 }, { label: '隐藏', value: 0 }]} /></Form.Item></Space>
          <Form.Item name="parent_id" label="上级菜单"><Select options={[{ label: '根菜单', value: 0 }, ...flatten(query.data ?? []).map((item) => ({ label: item.menu_name, value: item.id }))]} /></Form.Item>
          <Form.Item name="path" label="路由地址"><Input maxLength={255} /></Form.Item>
          <Form.Item name="component" label="组件路径"><Input maxLength={255} /></Form.Item>
          <Form.Item name="permission" label="权限标识"><Input maxLength={120} placeholder="例如 system:user:list" /></Form.Item>
          <Space className="system-form-row" size="large"><Form.Item name="icon" label="图标"><Input maxLength={64} /></Form.Item><Form.Item name="order_num" label="排序"><Input type="number" min={0} max={999999} /></Form.Item></Space>
        </Form>
      </Drawer>
    </PermissionGuard>
  );
}

function flatten(nodes: MenuItem[]): MenuItem[] { return nodes.flatMap((node) => [node, ...flatten(node.children ?? [])]); }
function toTreeNode(node: MenuItem, actions: { canAdd: boolean; canEdit: boolean; canDelete: boolean; openCreate: (id: number) => void; openEdit: (item: MenuItem) => void; deleteMenu: (id: number) => Promise<void> }): DataNode {
  return { key: node.id, title: <Space className="system-tree-node"><span>{node.menu_name}</span><Tag>{node.menu_type}</Tag>{node.permission ? <Typography.Text type="secondary">{node.permission}</Typography.Text> : null}{actions.canAdd ? <Button type="link" size="small" icon={<PlusOutlined />} title="新增子菜单" aria-label={`新增${node.menu_name}的子菜单`} onClick={() => actions.openCreate(node.id)} /> : null}{actions.canEdit ? <Button type="link" size="small" icon={<EditOutlined />} title="编辑菜单" aria-label={`编辑${node.menu_name}`} onClick={() => actions.openEdit(node)} /> : null}{actions.canDelete ? <Popconfirm title="删除菜单" description={`确定删除“${node.menu_name}”吗？`} okText="删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => actions.deleteMenu(node.id)}><Button type="link" danger size="small" icon={<DeleteOutlined />} title="删除菜单" aria-label={`删除${node.menu_name}`} /></Popconfirm> : null}</Space>, children: (node.children ?? []).map((child) => toTreeNode(child, actions)) };
}
