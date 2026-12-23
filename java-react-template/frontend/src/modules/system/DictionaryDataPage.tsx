import { ArrowLeftOutlined, DeleteOutlined, DownloadOutlined, EditOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { Button, Empty, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Table, Tag, message } from 'antd';
import type { TableProps } from 'antd';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { ROUTES } from '../../app/routes/route-constants';
import { saveDownloadedFile } from '../../shared/api/download-file';
import { PermissionGuard } from '../../shared/components/permission-guard/PermissionGuard';
import { RuoyiPage, RuoyiRightToolbar, useRuoyiColumns } from '../../shared/components/ruoyi-page/RuoyiPage';
import { useAppRuntime } from '../../shared/hooks/use-app-runtime';
import { useCan } from '../../shared/hooks/use-permission';
import {
  createDictionaryApi,
  type DictionaryData,
  type DictionaryDataDraft,
} from './api/dictionary-api';
import './system.css';

type SearchFields = { dictType?: string; dictLabel?: string; status?: string };

const pageSize = 10;

const initialDataColumns = [
  { key: 'dictCode', label: '字典编码', visible: true },
  { key: 'dictLabel', label: '字典标签', visible: true },
  { key: 'dictValue', label: '字典键值', visible: true },
  { key: 'dictSort', label: '字典排序', visible: true },
  { key: 'status', label: '状态', visible: true },
  { key: 'remark', label: '备注', visible: true },
  { key: 'createTime', label: '创建时间', visible: true },
];

export function DictionaryDataPage() {
  const runtime = useAppRuntime();
  const api = createDictionaryApi(runtime.apiClient);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const params = useParams();
  const routeDictId = params.dictId && /^\d+$/.test(params.dictId) ? Number(params.dictId) : undefined;
  const [messageApi, contextHolder] = message.useMessage();
  const [queryForm] = Form.useForm<SearchFields>();
  const [dataForm] = Form.useForm<DictionaryDataDraft>();
  const [page, setPage] = useState(1);
  const [showSearch, setShowSearch] = useState(true);
  const [filters, setFilters] = useState<SearchFields>({});
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [editingData, setEditingData] = useState<DictionaryData | null>(null);
  const [dataModalOpen, setDataModalOpen] = useState(false);
  const { columns: dataColumnConfig, visibleKeys: visibleDataKeys, setVisibleKeys: setVisibleDataKeys } = useRuoyiColumns(initialDataColumns);
  const canAdd = useCan('system:dict:add');
  const canEdit = useCan('system:dict:edit');
  const canRemove = useCan('system:dict:remove');
  const canExport = useCan('system:dict:export');

  const typeDetailQuery = useQuery({
    queryKey: ['system', 'dict-types', routeDictId],
    queryFn: () => api.getType(routeDictId!),
    enabled: routeDictId !== undefined,
  });
  const typeOptionsQuery = useQuery({
    queryKey: ['system', 'dict-types', 'options'],
    queryFn: () => api.listTypeOptions(),
  });
  const activeDictType = filters.dictType ?? typeDetailQuery.data?.dictType;
  const dataQuery = useQuery({
    queryKey: ['system', 'dict-data', page, activeDictType, filters],
    queryFn: () => api.listData({ pageNum: page, pageSize, ...filters, dictType: activeDictType }),
    enabled: Boolean(activeDictType),
  });

  useEffect(() => {
    if (typeDetailQuery.data && !filters.dictType) {
      queryForm.setFieldValue('dictType', typeDetailQuery.data.dictType);
    }
  }, [filters.dictType, queryForm, typeDetailQuery.data]);

  const saveData = useMutation({
    mutationFn: (values: DictionaryDataDraft) => editingData
      ? api.updateData({ ...values, dictCode: editingData.dictCode })
      : api.createData(values),
    onSuccess: () => {
      messageApi.success(editingData ? '字典数据已更新' : '字典数据已创建');
      setDataModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['system', 'dict-data'] });
    },
    onError: () => messageApi.error('保存失败，请检查服务连接或输入内容。'),
  });
  const removeData = useMutation({
    mutationFn: (ids: number[]) => api.deleteData(ids),
    onSuccess: () => {
      messageApi.success('字典数据已删除');
      setSelectedIds([]);
      queryClient.invalidateQueries({ queryKey: ['system', 'dict-data'] });
    },
    onError: () => messageApi.error('字典数据删除失败。'),
  });
  const exportData = useMutation({
    mutationFn: () => api.exportData({ ...filters, dictType: activeDictType }),
    onSuccess: (blob) => saveDownloadedFile(blob, `dictionary-data-${activeDictType ?? 'all'}.xlsx`),
    onError: () => messageApi.error('字典数据导出失败。'),
  });

  const openData = async (item?: DictionaryData) => {
    if (!activeDictType) {
      messageApi.warning('请先选择字典类型。');
      return;
    }
    if (item) {
      const detail = await api.getData(item.dictCode);
      setEditingData(detail);
      dataForm.setFieldsValue({
        dictSort: detail.dictSort,
        dictLabel: detail.dictLabel,
        dictValue: detail.dictValue,
        dictType: detail.dictType,
        cssClass: detail.cssClass ?? undefined,
        listClass: detail.listClass ?? undefined,
        isDefault: detail.isDefault,
        status: detail.status,
        remark: detail.remark ?? undefined,
      });
    } else {
      setEditingData(null);
      dataForm.setFieldsValue({ dictSort: 0, dictLabel: '', dictValue: '', dictType: activeDictType, isDefault: 'N', status: '0' });
    }
    setDataModalOpen(true);
  };

  const dataRows = dataQuery.data?.rows ?? [];
  const selectedData = dataRows.find((item) => item.dictCode === selectedIds[0]);
  const dataColumns: TableProps<DictionaryData>['columns'] = [
    { title: '字典编码', dataIndex: 'dictCode', key: 'dictCode', width: 90, align: 'center' },
    { title: '字典标签', dataIndex: 'dictLabel', key: 'dictLabel', ellipsis: true, render: (value, item) => renderDictLabel(value, item.listClass) },
    { title: '字典键值', dataIndex: 'dictValue', key: 'dictValue', ellipsis: true },
    { title: '字典排序', dataIndex: 'dictSort', key: 'dictSort', width: 90, align: 'center' },
    { title: '状态', dataIndex: 'status', key: 'status', width: 90, render: (value) => <Tag color={value === '0' ? 'success' : 'default'}>{value === '0' ? '正常' : '停用'}</Tag> },
    { title: '备注', dataIndex: 'remark', key: 'remark', ellipsis: true, render: (value) => value || '—' },
    { title: '创建时间', dataIndex: 'createTime', key: 'createTime', width: 170 },
    {
      title: '操作', key: 'actions', width: 128, align: 'center', render: (_, item) => <Space size="small">
        {canEdit ? <Button type="link" size="small" onClick={() => void openData(item)}>修改</Button> : null}
        {canRemove ? <Popconfirm title="删除字典数据" onConfirm={() => removeData.mutateAsync([item.dictCode])}><Button type="link" danger size="small">删除</Button></Popconfirm> : null}
      </Space>,
    },
  ];
  const visibleColumns = dataColumns.filter((column) => column.key === 'actions' || visibleDataKeys.has(String(column.key)));

  return (
    <PermissionGuard permission="system:dict:list">
      {contextHolder}
      <RuoyiPage
        title={typeDetailQuery.data && typeDetailQuery.data.dictType === activeDictType ? `${typeDetailQuery.data.dictName} · 字典数据` : '字典数据'}
        description="维护当前字典的标签、键值、排序与回显样式。"
        error={dataQuery.isError || typeDetailQuery.isError || typeOptionsQuery.isError ? '数据加载失败，请检查连接后重试。' : undefined}
        onRetry={() => { if (routeDictId !== undefined) void typeDetailQuery.refetch(); void typeOptionsQuery.refetch(); if (activeDictType) void dataQuery.refetch(); }}
        selectedCount={selectedIds.length}
        showSearch={showSearch}
        search={
        <Form<SearchFields> form={queryForm} layout="inline" onFinish={(values) => { setPage(1); setFilters(values); }}>
          <Form.Item label="字典名称" name="dictType"><Select loading={typeOptionsQuery.isLoading} options={(typeOptionsQuery.data ?? []).map((item) => ({ label: item.dictName, value: item.dictType }))} /></Form.Item>
          <Form.Item label="字典标签" name="dictLabel"><Input allowClear placeholder="请输入字典标签" /></Form.Item>
          <Form.Item label="状态" name="status"><Select allowClear placeholder="数据状态" options={[{ label: '正常', value: '0' }, { label: '停用', value: '1' }]} /></Form.Item>
          <Form.Item>
            <Space size={8}>
              <Button htmlType="submit" icon={<SearchOutlined />} size="small">搜索</Button>
              <Button size="small" onClick={() => { queryForm.resetFields(); queryForm.setFieldValue('dictType', typeDetailQuery.data?.dictType); setFilters({}); setPage(1); }}>重置</Button>
            </Space>
          </Form.Item>
        </Form>
        }
        actions={
          <>
            {canAdd ? <Button type="primary" icon={<PlusOutlined />} size="small" onClick={() => void openData()}>新增</Button> : null}
            {canEdit ? <Button icon={<EditOutlined />} size="small" disabled={selectedIds.length !== 1 || !selectedData} onClick={() => selectedData && void openData(selectedData)}>修改</Button> : null}
            {canRemove ? <Popconfirm title="删除字典数据" description={`确定删除选中的 ${selectedIds.length} 条字典数据吗？`} okText="删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => selectedIds.length > 0 && removeData.mutateAsync(selectedIds)}><Button danger icon={<DeleteOutlined />} size="small" disabled={selectedIds.length === 0}>删除</Button></Popconfirm> : null}
            {canExport ? <Button icon={<DownloadOutlined />} loading={exportData.isPending} size="small" disabled={!activeDictType} onClick={() => exportData.mutate()}>导出</Button> : null}
            <Button icon={<ArrowLeftOutlined />} size="small" onClick={() => navigate(ROUTES.systemDictionaries)}>返回字典</Button>
          </>
        }
        rightToolbar={<RuoyiRightToolbar showSearch={showSearch} onToggleSearch={() => setShowSearch((value) => !value)} onRefresh={() => dataQuery.refetch()} columns={dataColumnConfig} visibleKeys={visibleDataKeys} onVisibleKeysChange={setVisibleDataKeys} />}
      >
        <Table<DictionaryData>
          rowKey="dictCode"
          columns={visibleColumns}
          dataSource={dataRows}
          loading={typeDetailQuery.isLoading || dataQuery.isLoading || dataQuery.isFetching || typeOptionsQuery.isFetching}
          locale={{
            emptyText: activeDictType ? '暂无字典数据' : (
              <div className="ruoyi-page__table-empty">
                <Empty description="请先选择字典类型，或从字典管理点击字典类型进入" />
              </div>
            ),
          }}
          rowSelection={{ columnWidth: 48, getCheckboxProps: (record) => ({ name: 'row-selection', 'aria-label': `选择 ${record.dictLabel}` }), selectedRowKeys: selectedIds, onChange: (keys) => setSelectedIds(keys.map(Number)) }}
          pagination={{ current: page, pageSize, total: dataQuery.data?.total ?? 0, onChange: setPage, showSizeChanger: false }}
          scroll={{ x: 900 }}
        />
      </RuoyiPage>

      <Modal className="ruoyi-dialog" title={editingData ? '编辑字典数据' : '新增字典数据'} open={dataModalOpen} width={560} destroyOnHidden forceRender okText="确定" cancelText="取消" confirmLoading={saveData.isPending} onCancel={() => setDataModalOpen(false)} onOk={() => dataForm.submit()}>
        <Form<DictionaryDataDraft> className="ruoyi-dialog-form" form={dataForm} layout="vertical" onFinish={(values) => saveData.mutate(values)}>
          <h3 className="ruoyi-dialog__section-title">数据定义</h3>
          <Form.Item name="dictType" label="字典类型"><Input disabled /></Form.Item>
          <Form.Item name="dictLabel" label="数据标签" rules={[{ required: true, message: '请输入数据标签' }]}><Input maxLength={100} /></Form.Item>
          <Form.Item name="dictValue" label="数据键值" rules={[{ required: true, message: '请输入数据键值' }]}><Input maxLength={100} /></Form.Item>
          <h3 className="ruoyi-dialog__section-title">显示配置</h3>
          <Form.Item name="cssClass" label="样式属性"><Input maxLength={100} /></Form.Item>
          <Form.Item name="dictSort" label="显示排序"><InputNumber min={0} max={9999} /></Form.Item>
          <Form.Item name="listClass" label="回显样式"><Select options={listClassOptions} /></Form.Item>
          <Space className="system-form-row">
            <Form.Item name="isDefault" label="默认值"><Select options={[{ label: '是', value: 'Y' }, { label: '否', value: 'N' }]} /></Form.Item>
            <Form.Item name="status" label="状态"><Select options={[{ label: '正常', value: '0' }, { label: '停用', value: '1' }]} /></Form.Item>
          </Space>
          <Form.Item name="remark" label="备注"><Input.TextArea rows={3} maxLength={500} /></Form.Item>
        </Form>
      </Modal>
    </PermissionGuard>
  );
}

const listClassOptions = [
  { label: '默认(default)', value: 'default' },
  { label: '主要(primary)', value: 'primary' },
  { label: '成功(success)', value: 'success' },
  { label: '信息(info)', value: 'processing' },
  { label: '警告(warning)', value: 'warning' },
  { label: '危险(danger)', value: 'error' },
];

function renderDictLabel(label: string, listClass?: string | null) {
  if (!listClass || listClass === 'default') return label;
  return <Tag color={listClass === 'primary' ? undefined : listClass}>{label}</Tag>;
}
