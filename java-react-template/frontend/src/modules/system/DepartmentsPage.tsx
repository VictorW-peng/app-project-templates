import { DeleteOutlined, EditOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { Button, Empty, Form, Input, Modal, Popconfirm, Select, Space, Spin, Table, Tag, message } from 'antd';
import type { TableProps } from 'antd';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { PermissionGuard } from '../../shared/components/permission-guard/PermissionGuard';
import { RuoyiPage, RuoyiRightToolbar } from '../../shared/components/ruoyi-page/RuoyiPage';
import { useAppRuntime } from '../../shared/hooks/use-app-runtime';
import { useCan } from '../../shared/hooks/use-permission';
import { createSystemApi, type DepartmentDraft, type DepartmentItem, type DepartmentPatch } from './api/system-api';
import './system.css';

type DepartmentForm = DepartmentDraft;

export function DepartmentsPage() {
  const runtime = useAppRuntime();
  const api = createSystemApi(runtime.apiClient);
  const queryClient = useQueryClient();
  const [messageApi, messageContext] = message.useMessage();
  const [form] = Form.useForm<DepartmentForm>();
  const [queryForm] = Form.useForm<{ dept_name?: string; status?: number }>();
  const [showSearch, setShowSearch] = useState(true);
  const [filters, setFilters] = useState<{ dept_name?: string; status?: number }>({});
  const [isExpandAll, setIsExpandAll] = useState(true);
  const [editing, setEditing] = useState<DepartmentItem | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const canAdd = useCan('system:dept:add');
  const canEdit = useCan('system:dept:edit');
  const canDelete = useCan('system:dept:remove');
  const query = useQuery({ queryKey: ['system', 'departments', filters], queryFn: () => api.listDepartments(filters) });
  const parentQuery = useQuery({
    queryKey: ['system', 'departments', 'parent-options', editing?.id ?? 0],
    queryFn: () => editing ? api.listDepartmentsExcludeChild(editing.id) : api.listDepartments(),
    enabled: modalOpen,
  });
  const saveMutation = useMutation({
    mutationFn: (values: DepartmentForm) => editing ? api.updateDepartment(editing.id, values as DepartmentPatch) : api.createDepartment(values),
    onSuccess: () => { messageApi.success(editing ? '部门已更新' : '部门已创建'); setModalOpen(false); queryClient.invalidateQueries({ queryKey: ['system', 'departments'] }); },
    onError: () => messageApi.error('保存失败，请检查服务连接或输入内容。'),
  });
  const deleteMutation = useMutation({
    mutationFn: (deptId: number) => api.deleteDepartment(deptId),
    onSuccess: () => { messageApi.success('部门已删除'); queryClient.invalidateQueries({ queryKey: ['system', 'departments'] }); },
    onError: () => messageApi.error('删除失败，请确认部门下没有子部门或用户。'),
  });
  const openCreate = (parentId = 0) => { setEditing(null); form.resetFields(); form.setFieldsValue({ parent_id: parentId, order_num: 0, status: 1 }); setModalOpen(true); };
  const openEdit = async (item: DepartmentItem) => {
    try {
      const detail = await api.getDepartment(item.id);
      setEditing(detail);
      form.setFieldsValue({
        parent_id: detail.parent_id,
        dept_name: detail.dept_name,
        order_num: detail.order_num,
        leader: detail.leader,
        phone: detail.phone,
        email: detail.email,
        status: detail.status,
      });
      setModalOpen(true);
    } catch {
      messageApi.error('部门详情加载失败，请稍后重试。');
    }
  };
  const departmentRows = query.data ?? [];
  const columns: TableProps<DepartmentItem>['columns'] = [
    { title: '部门名称', dataIndex: 'dept_name', key: 'dept_name', width: 260 },
    { title: '排序', dataIndex: 'order_num', key: 'order_num', width: 120, align: 'center' },
    { title: '状态', dataIndex: 'status', key: 'status', width: 100, render: (value: number) => <Tag color={value === 1 ? 'success' : 'default'}>{value === 1 ? '正常' : '停用'}</Tag> },
    { title: '创建时间', dataIndex: 'created_at', key: 'created_at', width: 180 },
    {
      title: '操作',
      key: 'actions',
      align: 'center',
      render: (_, item) => (
        <Space size="small">
          {canEdit ? <Button type="link" size="small" icon={<EditOutlined />} onClick={() => void openEdit(item)}>修改</Button> : null}
          {canAdd ? <Button type="link" size="small" icon={<PlusOutlined />} onClick={() => openCreate(item.id)}>新增</Button> : null}
          {canDelete && item.parent_id !== 0 ? <Popconfirm title="删除部门" description={`是否确认删除名称为“${item.dept_name}”的数据项？`} okText="确定" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => deleteMutation.mutateAsync(item.id)}><Button type="link" danger size="small" icon={<DeleteOutlined />}>删除</Button></Popconfirm> : null}
        </Space>
      ),
    },
  ];

  return (
    <PermissionGuard permission="system:dept:list">
      {messageContext}
      <RuoyiPage
        title="部门管理"
        description="按组织层级维护部门、负责人和联系方式，可展开查看下级部门。"
        error={query.isError ? '数据加载失败，请检查连接后重试。' : undefined}
        onRetry={() => { void query.refetch(); }}
        showSearch={showSearch}
        search={
          <Form form={queryForm} layout="inline" onFinish={(values) => setFilters(values)}>
            <Form.Item label="部门名称" name="dept_name"><Input allowClear placeholder="请输入部门名称" /></Form.Item>
            <Form.Item label="状态" name="status"><Select allowClear placeholder="部门状态" options={[{ label: '正常', value: 1 }, { label: '停用', value: 0 }]} /></Form.Item>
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
        {!query.isLoading && !query.isError && !departmentRows.length ? <Empty description="暂无部门数据" /> : null}
        {departmentRows.length ? <Table key={isExpandAll ? 'dept-expand' : 'dept-collapse'} rowKey="id" columns={columns} scroll={{ x: 900 }} dataSource={departmentRows} defaultExpandAllRows={isExpandAll} pagination={false} loading={query.isFetching} /> : null}
      </RuoyiPage>
      <Modal className="ruoyi-dialog" title={editing ? '编辑部门' : '新建部门'} open={modalOpen} width={620} destroyOnHidden forceRender okText="确定" cancelText="取消" confirmLoading={saveMutation.isPending} onCancel={() => setModalOpen(false)} onOk={() => form.submit()}>
        <Form<DepartmentForm> className="ruoyi-dialog-form" form={form} layout="vertical" onFinish={(values) => saveMutation.mutate(values)}>
          <Form.Item name="dept_name" label="部门名称" rules={[{ required: true, message: '请输入部门名称' }]}><Input maxLength={128} /></Form.Item>
          <Form.Item name="parent_id" label="上级部门"><Select loading={parentQuery.isFetching} options={[{ label: '根部门', value: 0 }, ...flatten(parentQuery.data ?? []).map((item) => ({ label: item.dept_name, value: item.id }))]} /></Form.Item>
          <Space className="system-form-row" size="large"><Form.Item name="leader" label="负责人"><Input maxLength={20} /></Form.Item><Form.Item name="phone" label="联系电话"><Input maxLength={11} /></Form.Item></Space>
          <Form.Item name="email" label="邮箱"><Input maxLength={50} /></Form.Item>
          <Space className="system-form-row" size="large"><Form.Item name="order_num" label="排序"><Input type="number" min={0} max={999999} /></Form.Item><Form.Item name="status" label="状态"><Select options={[{ label: '正常', value: 1 }, { label: '停用', value: 0 }]} /></Form.Item></Space>
        </Form>
      </Modal>
    </PermissionGuard>
  );
}

function flatten(nodes: DepartmentItem[]): DepartmentItem[] { return nodes.flatMap((node) => [node, ...flatten(node.children ?? [])]); }
