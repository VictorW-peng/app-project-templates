import { DeleteOutlined, EditOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { Button, Empty, Form, Input, Modal, Popconfirm, Select, Space, Spin, Table, Tag, message } from 'antd';
import type { TableProps } from 'antd';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { PermissionGuard } from '../../shared/components/permission-guard/PermissionGuard';
import { RuoyiPage, RuoyiRightToolbar } from '../../shared/components/ruoyi-page/RuoyiPage';
import { useAppRuntime } from '../../shared/hooks/use-app-runtime';
import { useCan } from '../../shared/hooks/use-permission';
import { createSystemApi, type MenuDraft, type MenuItem, type MenuPatch } from './api/system-api';
import './system.css';

type MenuForm = MenuDraft;

export function MenusPage() {
  const runtime = useAppRuntime();
  const api = createSystemApi(runtime.apiClient);
  const queryClient = useQueryClient();
  const [messageApi, messageContext] = message.useMessage();
  const [form] = Form.useForm<MenuForm>();
  const [queryForm] = Form.useForm<{ menu_name?: string; status?: number }>();
  const [showSearch, setShowSearch] = useState(true);
  const [filters, setFilters] = useState<{ menu_name?: string; status?: number }>({});
  const [isExpandAll, setIsExpandAll] = useState(false);
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const canAdd = useCan('system:menu:add');
  const canEdit = useCan('system:menu:edit');
  const canDelete = useCan('system:menu:remove');
  const query = useQuery({ queryKey: ['system', 'menus', filters], queryFn: () => api.listMenus(filters) });
  const parentQuery = useQuery({
    queryKey: ['system', 'menus', 'parent-options'],
    queryFn: () => api.listMenus(),
    enabled: modalOpen,
  });
  const saveMutation = useMutation({
    mutationFn: (values: MenuForm) => editing ? api.updateMenu(editing.id, values as MenuPatch) : api.createMenu(values),
    onSuccess: () => { messageApi.success(editing ? '菜单已更新' : '菜单已创建'); setModalOpen(false); queryClient.invalidateQueries({ queryKey: ['system', 'menus'] }); },
    onError: () => messageApi.error('保存失败，请检查服务连接或输入内容。'),
  });
  const deleteMutation = useMutation({
    mutationFn: (menuId: number) => api.deleteMenu(menuId),
    onSuccess: () => { messageApi.success('菜单已删除'); queryClient.invalidateQueries({ queryKey: ['system', 'menus'] }); },
    onError: () => messageApi.error('删除失败，请先处理子菜单或角色授权关系。'),
  });
  const openCreate = (parentId = 0) => { setEditing(null); form.resetFields(); form.setFieldsValue({ parent_id: parentId, menu_type: 'M', order_num: 0, visible: 1, status: 1, is_frame: 1, is_cache: 0 }); setModalOpen(true); };
  const openEdit = async (item: MenuItem) => {
    try {
      const detail = await api.getMenu(item.id);
      setEditing(detail);
      form.setFieldsValue({
        parent_id: detail.parent_id,
        menu_name: detail.menu_name,
        menu_type: detail.menu_type,
        path: detail.path ?? undefined,
        component: detail.component ?? undefined,
        query: detail.query ?? undefined,
        route_name: detail.route_name ?? undefined,
        is_frame: detail.is_frame,
        is_cache: detail.is_cache,
        permission: detail.permission ?? undefined,
        icon: detail.icon ?? undefined,
        order_num: detail.order_num,
        visible: detail.visible,
        status: detail.status,
        remark: detail.remark ?? undefined,
      });
      setModalOpen(true);
    } catch {
      messageApi.error('菜单详情加载失败，请稍后重试。');
    }
  };
  const menuRows = query.data ?? [];
  const columns: TableProps<MenuItem>['columns'] = [
    { title: '菜单名称', dataIndex: 'menu_name', key: 'menu_name', width: 180, ellipsis: true },
    { title: '图标', dataIndex: 'icon', key: 'icon', width: 100, align: 'center', render: (value) => <Tag>{value || '#'}</Tag> },
    { title: '排序', dataIndex: 'order_num', key: 'order_num', width: 70, align: 'center' },
    { title: '权限标识', dataIndex: 'permission', key: 'permission', ellipsis: true, render: (value) => value || '—' },
    { title: '组件路径', dataIndex: 'component', key: 'component', ellipsis: true, render: (value) => value || '—' },
    { title: '状态', dataIndex: 'status', key: 'status', width: 90, render: (value: number) => <Tag color={value === 1 ? 'success' : 'default'}>{value === 1 ? '正常' : '停用'}</Tag> },
    { title: '创建时间', dataIndex: 'created_at', key: 'created_at', width: 170 },
    {
      title: '操作',
      key: 'actions',
      align: 'center',
      render: (_, item) => (
        <Space size="small">
          {canEdit ? <Button type="link" size="small" icon={<EditOutlined />} onClick={() => void openEdit(item)}>修改</Button> : null}
          {canAdd ? <Button type="link" size="small" icon={<PlusOutlined />} onClick={() => openCreate(item.id)}>新增</Button> : null}
          {canDelete ? <Popconfirm title="删除菜单" description={`是否确认删除名称为“${item.menu_name}”的数据项？`} okText="确定" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => deleteMutation.mutateAsync(item.id)}><Button type="link" danger size="small" icon={<DeleteOutlined />}>删除</Button></Popconfirm> : null}
        </Space>
      ),
    },
  ];

  return (
    <PermissionGuard permission="system:menu:list">
      {messageContext}
      <RuoyiPage
        title="菜单权限"
        description="维护目录、菜单和按钮权限，配置路由与展示方式。"
        error={query.isError ? '数据加载失败，请检查连接后重试。' : undefined}
        onRetry={() => { void query.refetch(); }}
        showSearch={showSearch}
        search={
          <Form form={queryForm} layout="inline" onFinish={(values) => setFilters(values)}>
            <Form.Item label="菜单名称" name="menu_name"><Input allowClear placeholder="请输入菜单名称" /></Form.Item>
            <Form.Item label="状态" name="status"><Select allowClear placeholder="菜单状态" options={[{ label: '正常', value: 1 }, { label: '停用', value: 0 }]} /></Form.Item>
            <Form.Item>
              <Space size={8}>
                <Button htmlType="submit" icon={<SearchOutlined />} size="small">搜索</Button>
                <Button size="small" onClick={() => { queryForm.resetFields(); setFilters({}); }}>重置</Button>
              </Space>
            </Form.Item>
          </Form>
        }
        actions={<>
          {canAdd ? <Button type="primary" icon={<PlusOutlined />} size="small" onClick={() => openCreate()}>新增</Button> : null}
          <Button size="small" onClick={() => setIsExpandAll((value) => !value)}>展开/折叠</Button>
        </>}
        rightToolbar={<RuoyiRightToolbar showSearch={showSearch} onToggleSearch={() => setShowSearch((value) => !value)} onRefresh={() => query.refetch()} />}
      >
        
        {query.isLoading ? <div className="system-page__center"><Spin /></div> : null}
        {!query.isLoading && !query.isError && !menuRows.length ? <Empty description="暂无菜单数据" /> : null}
        {menuRows.length ? <Table key={isExpandAll ? 'menu-expand' : 'menu-collapse'} rowKey="id" columns={columns} dataSource={menuRows} defaultExpandAllRows={isExpandAll} pagination={false} loading={query.isFetching} scroll={{ x: 1080 }} /> : null}
      </RuoyiPage>
      <Modal className="ruoyi-dialog" title={editing ? '编辑菜单' : '新建菜单'} open={modalOpen} width={720} destroyOnHidden forceRender okText="确定" cancelText="取消" confirmLoading={saveMutation.isPending} onCancel={() => setModalOpen(false)} onOk={() => form.submit()}>
        <Form<MenuForm> className="ruoyi-dialog-form" form={form} layout="vertical" onFinish={(values) => saveMutation.mutate(values)}>
          <h3 className="ruoyi-dialog__section-title">基础信息</h3>
          <Form.Item name="menu_name" label="菜单名称" rules={[{ required: true, message: '请输入菜单名称' }]}><Input maxLength={128} /></Form.Item>
          <Space className="system-form-row" size="large"><Form.Item name="menu_type" label="类型" rules={[{ required: true, message: '请选择菜单类型' }]}><Select options={[{ label: '目录', value: 'M' }, { label: '菜单', value: 'C' }, { label: '按钮', value: 'F' }]} /></Form.Item><Form.Item name="visible" label="显示"><Select options={[{ label: '显示', value: 1 }, { label: '隐藏', value: 0 }]} /></Form.Item></Space>
          <Form.Item name="parent_id" label="上级菜单"><Select loading={parentQuery.isFetching} options={[{ label: '根菜单', value: 0 }, ...flatten(parentQuery.data ?? []).filter((item) => item.id !== editing?.id).map((item) => ({ label: item.menu_name, value: item.id }))]} /></Form.Item>
          <h3 className="ruoyi-dialog__section-title">路由与权限</h3>
          <Form.Item name="path" label="路由地址"><Input maxLength={255} /></Form.Item>
          <Form.Item name="component" label="组件路径"><Input maxLength={255} /></Form.Item>
          <Form.Item name="route_name" label="路由名称"><Input maxLength={50} /></Form.Item>
          <Form.Item name="query" label="路由参数"><Input maxLength={255} /></Form.Item>
          <Form.Item name="permission" label="权限标识"><Input maxLength={120} placeholder="例如 system:user:list" /></Form.Item>
          <Space className="system-form-row" size="large"><Form.Item name="is_frame" label="外链"><Select options={[{ label: '否', value: 1 }, { label: '是', value: 0 }]} /></Form.Item><Form.Item name="is_cache" label="页面缓存"><Select options={[{ label: '缓存', value: 0 }, { label: '不缓存', value: 1 }]} /></Form.Item><Form.Item name="status" label="状态"><Select options={[{ label: '正常', value: 1 }, { label: '停用', value: 0 }]} /></Form.Item></Space>
          <Space className="system-form-row" size="large"><Form.Item name="icon" label="图标"><Input maxLength={64} /></Form.Item><Form.Item name="order_num" label="排序"><Input type="number" min={0} max={999999} /></Form.Item></Space>
          <h3 className="ruoyi-dialog__section-title">补充说明</h3>
          <Form.Item name="remark" label="备注"><Input.TextArea rows={3} maxLength={500} /></Form.Item>
        </Form>
      </Modal>
    </PermissionGuard>
  );
}

function flatten(nodes: MenuItem[]): MenuItem[] { return nodes.flatMap((node) => [node, ...flatten(node.children ?? [])]); }
