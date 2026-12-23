import { DeleteOutlined, DownloadOutlined, EditOutlined, PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { Button, Form, Input, Modal, Popconfirm, Select, Space, Table, Tag, message } from 'antd';
import type { TableProps } from 'antd';
import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { ROUTES } from '../../app/routes/route-constants';
import { saveDownloadedFile } from '../../shared/api/download-file';
import { PermissionGuard } from '../../shared/components/permission-guard/PermissionGuard';
import { RuoyiPage, RuoyiRightToolbar, useRuoyiColumns } from '../../shared/components/ruoyi-page/RuoyiPage';
import { useAppRuntime } from '../../shared/hooks/use-app-runtime';
import { useCan } from '../../shared/hooks/use-permission';
import { createDictionaryApi, type DictionaryType, type DictionaryTypeDraft } from './api/dictionary-api';
import './system.css';

type SearchFields = { dictName?: string; dictType?: string; status?: string };

const pageSize = 10;

const initialTypeColumns = [
  { key: 'dictId', label: '字典编号', visible: true },
  { key: 'dictName', label: '字典名称', visible: true },
  { key: 'dictType', label: '字典类型', visible: true },
  { key: 'status', label: '状态', visible: true },
  { key: 'createTime', label: '创建时间', visible: true },
  { key: 'remark', label: '备注', visible: true },
];

export function DictionariesPage() {
  const runtime = useAppRuntime();
  const api = createDictionaryApi(runtime.apiClient);
  const queryClient = useQueryClient();
  const [messageApi, contextHolder] = message.useMessage();
  const [queryForm] = Form.useForm<SearchFields>();
  const [typeForm] = Form.useForm<DictionaryTypeDraft>();
  const [page, setPage] = useState(1);
  const [showSearch, setShowSearch] = useState(true);
  const [filters, setFilters] = useState<SearchFields>({});
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [editingType, setEditingType] = useState<DictionaryType | null>(null);
  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const { columns: typeColumnConfig, visibleKeys: visibleTypeKeys, setVisibleKeys: setVisibleTypeKeys } = useRuoyiColumns(initialTypeColumns);
  const canAdd = useCan('system:dict:add');
  const canEdit = useCan('system:dict:edit');
  const canRemove = useCan('system:dict:remove');
  const canExport = useCan('system:dict:export');

  const typesQuery = useQuery({
    queryKey: ['system', 'dict-types', page, filters],
    queryFn: () => api.listTypes({ pageNum: page, pageSize, ...filters }),
  });

  const saveType = useMutation({
    mutationFn: (values: DictionaryTypeDraft) => editingType
      ? api.updateType({ ...values, dictId: editingType.dictId })
      : api.createType(values),
    onSuccess: () => {
      messageApi.success(editingType ? '字典类型已更新' : '字典类型已创建');
      setTypeModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['system', 'dict-types'] });
    },
    onError: () => messageApi.error('保存失败，请检查服务连接或输入内容。'),
  });
  const removeType = useMutation({
    mutationFn: (ids: number[]) => api.deleteTypes(ids),
    onSuccess: () => {
      messageApi.success('字典类型已删除');
      setSelectedIds([]);
      queryClient.invalidateQueries({ queryKey: ['system', 'dict-types'] });
    },
    onError: () => messageApi.error('删除失败；请先删除该类型下的全部字典数据。'),
  });
  const refreshCache = useMutation({
    mutationFn: () => api.refreshCache(),
    onSuccess: () => messageApi.success('字典缓存已刷新'),
    onError: () => messageApi.error('刷新缓存失败。'),
  });
  const exportTypes = useMutation({
    mutationFn: () => api.exportTypes(filters),
    onSuccess: (blob) => saveDownloadedFile(blob, `dictionary-types-${Date.now()}.xlsx`),
    onError: () => messageApi.error('字典类型导出失败。'),
  });

  const openType = async (item?: DictionaryType) => {
    if (item) {
      const detail = await api.getType(item.dictId);
      setEditingType(detail);
      typeForm.setFieldsValue({
        dictName: detail.dictName,
        dictType: detail.dictType,
        status: detail.status,
        remark: detail.remark ?? undefined,
      });
    } else {
      setEditingType(null);
      typeForm.setFieldsValue({ dictName: '', dictType: '', status: '0', remark: '' });
    }
    setTypeModalOpen(true);
  };

  const typeRows = typesQuery.data?.rows ?? [];
  const selectedType = typeRows.find((item) => item.dictId === selectedIds[0]);
  const allTypeColumns: TableProps<DictionaryType>['columns'] = [
    { title: '字典编号', dataIndex: 'dictId', key: 'dictId', width: 90, align: 'center' },
    { title: '字典名称', dataIndex: 'dictName', key: 'dictName', ellipsis: true },
    {
      title: '字典类型',
      dataIndex: 'dictType',
      key: 'dictType',
      ellipsis: true,
      render: (value: string, item) => (
        <Link to={`${ROUTES.systemDictionaryData}/${item.dictId}`}>
          {value}
        </Link>
      ),
    },
    { title: '状态', dataIndex: 'status', key: 'status', width: 90, render: (value) => <Tag color={value === '0' ? 'success' : 'default'}>{value === '0' ? '正常' : '停用'}</Tag> },
    { title: '创建时间', dataIndex: 'createTime', key: 'createTime', width: 170 },
    { title: '备注', dataIndex: 'remark', key: 'remark', ellipsis: true, render: (value) => value || '—' },
    {
      title: '操作', key: 'actions', width: 128, align: 'center', render: (_, item) => <Space size="small">
        {canEdit ? <Button type="link" size="small" onClick={() => void openType(item)}>修改</Button> : null}
        {canRemove ? <Popconfirm title="删除字典类型" description="仅空字典类型可以删除；请先删除其全部字典数据。" onConfirm={() => removeType.mutateAsync([item.dictId])}><Button type="link" danger size="small">删除</Button></Popconfirm> : null}
      </Space>,
    },
  ];
  const typeColumns = allTypeColumns.filter((column) => column.key === 'actions' || visibleTypeKeys.has(String(column.key)));

  return (
    <PermissionGuard permission="system:dict:list">
      {contextHolder}
      <RuoyiPage
        title="字典管理"
        description="统一维护字典类型，点击字典类型进入对应的数据项。"
        error={typesQuery.isError ? '数据加载失败，请检查连接后重试。' : undefined}
        onRetry={() => { void typesQuery.refetch(); }}
        selectedCount={selectedIds.length}
        showSearch={showSearch}
        search={
        <Form<SearchFields> form={queryForm} layout="inline" onFinish={(values) => { setPage(1); setFilters(values); }}>
          <Form.Item label="字典名称" name="dictName"><Input allowClear placeholder="请输入字典名称" /></Form.Item>
          <Form.Item label="字典类型" name="dictType"><Input allowClear placeholder="请输入字典类型" /></Form.Item>
          <Form.Item label="状态" name="status"><Select allowClear placeholder="字典状态" options={[{ label: '正常', value: '0' }, { label: '停用', value: '1' }]} /></Form.Item>
          <Form.Item>
            <Space size={8}>
              <Button htmlType="submit" icon={<SearchOutlined />} size="small">搜索</Button>
              <Button size="small" onClick={() => { queryForm.resetFields(); setFilters({}); setPage(1); }}>重置</Button>
            </Space>
          </Form.Item>
        </Form>
        }
        actions={
          <>
            {canAdd ? <Button type="primary" icon={<PlusOutlined />} size="small" onClick={() => void openType()}>新增</Button> : null}
            {canEdit ? <Button icon={<EditOutlined />} size="small" disabled={selectedIds.length !== 1 || !selectedType} onClick={() => selectedType && void openType(selectedType)}>修改</Button> : null}
            {canRemove ? <Popconfirm title="删除字典类型" description={`确定删除选中的 ${selectedIds.length} 个字典类型吗？`} okText="删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => selectedIds.length > 0 && removeType.mutateAsync(selectedIds)}><Button danger icon={<DeleteOutlined />} size="small" disabled={selectedIds.length === 0}>删除</Button></Popconfirm> : null}
            {canExport ? <Button icon={<DownloadOutlined />} loading={exportTypes.isPending} size="small" onClick={() => exportTypes.mutate()}>导出</Button> : null}
            {canRemove ? <Button icon={<ReloadOutlined />} loading={refreshCache.isPending} size="small" onClick={() => refreshCache.mutate()}>刷新缓存</Button> : null}
          </>
        }
        rightToolbar={<RuoyiRightToolbar showSearch={showSearch} onToggleSearch={() => setShowSearch((value) => !value)} onRefresh={() => typesQuery.refetch()} columns={typeColumnConfig} visibleKeys={visibleTypeKeys} onVisibleKeysChange={setVisibleTypeKeys} />}
      >
        <Table<DictionaryType>
          rowKey="dictId"
          columns={typeColumns}
          dataSource={typeRows}
          loading={typesQuery.isLoading || typesQuery.isFetching}
          rowSelection={{ columnWidth: 48, getCheckboxProps: (record) => ({ name: 'row-selection', 'aria-label': `选择 ${record.dictName}` }), selectedRowKeys: selectedIds, onChange: (keys) => setSelectedIds(keys.map(Number)) }}
          pagination={{ current: page, pageSize, total: typesQuery.data?.total ?? 0, onChange: setPage, showSizeChanger: false }}
          scroll={{ x: 860 }}
        />
      </RuoyiPage>

      <Modal className="ruoyi-dialog" title={editingType ? '编辑字典类型' : '新建字典类型'} open={typeModalOpen} width={560} destroyOnHidden forceRender okText="确定" cancelText="取消" confirmLoading={saveType.isPending} onCancel={() => setTypeModalOpen(false)} onOk={() => typeForm.submit()}>
        <Form<DictionaryTypeDraft> className="ruoyi-dialog-form" form={typeForm} layout="vertical" onFinish={(values) => saveType.mutate(values)}>
          <Form.Item name="dictName" label="字典名称" rules={[{ required: true, message: '请输入字典名称' }]}><Input maxLength={100} /></Form.Item>
          <Form.Item name="dictType" label="字典类型" rules={[{ required: true, pattern: /^[a-z][a-z0-9_]*$/, message: '使用小写字母、数字和下划线' }]}><Input disabled={Boolean(editingType)} maxLength={100} /></Form.Item>
          <Form.Item name="status" label="状态"><Select options={[{ label: '正常', value: '0' }, { label: '停用', value: '1' }]} /></Form.Item>
          <Form.Item name="remark" label="备注"><Input.TextArea rows={3} maxLength={500} /></Form.Item>
        </Form>
      </Modal>
    </PermissionGuard>
  );
}
