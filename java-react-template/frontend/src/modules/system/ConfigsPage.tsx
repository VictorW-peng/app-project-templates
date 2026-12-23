import { DeleteOutlined, DownloadOutlined, EditOutlined, PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { Button, Form, Input, Modal, Popconfirm, Select, Space, Table, Tag, Typography, message } from 'antd';
import type { TableProps } from 'antd';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { saveDownloadedFile } from '../../shared/api/download-file';
import { PermissionGuard } from '../../shared/components/permission-guard/PermissionGuard';
import { RuoyiPage, RuoyiRightToolbar, useRuoyiColumns } from '../../shared/components/ruoyi-page/RuoyiPage';
import { useAppRuntime } from '../../shared/hooks/use-app-runtime';
import { useCan } from '../../shared/hooks/use-permission';
import { createConfigApi, type SystemConfig, type SystemConfigDraft, type SystemConfigQuery } from './api/config-api';
import './system.css';

type SearchFields = Pick<SystemConfigQuery, 'configName' | 'configKey' | 'configType' | 'beginTime' | 'endTime'>;

const pageSize = 10;

const initialColumns = [
  { key: 'configId', label: '参数编号', visible: true },
  { key: 'configName', label: '参数名称', visible: true },
  { key: 'configKey', label: '参数键名', visible: true },
  { key: 'configValue', label: '参数键值', visible: true },
  { key: 'configType', label: '系统内置', visible: true },
  { key: 'createTime', label: '创建时间', visible: true },
  { key: 'remark', label: '备注', visible: true },
];

export function ConfigsPage() {
  const runtime = useAppRuntime();
  const api = createConfigApi(runtime.apiClient);
  const queryClient = useQueryClient();
  const [messageApi, contextHolder] = message.useMessage();
  const [queryForm] = Form.useForm<SearchFields>();
  const [configForm] = Form.useForm<SystemConfigDraft>();
  const [page, setPage] = useState(1);
  const [showSearch, setShowSearch] = useState(true);
  const [filters, setFilters] = useState<SearchFields>({});
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [editing, setEditing] = useState<SystemConfig | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const { columns: columnConfig, visibleKeys, setVisibleKeys } = useRuoyiColumns(initialColumns);
  const canAdd = useCan('system:config:add');
  const canEdit = useCan('system:config:edit');
  const canRemove = useCan('system:config:remove');
  const canExport = useCan('system:config:export');

  const configsQuery = useQuery({
    queryKey: ['system', 'configs', page, filters],
    queryFn: () => api.listConfigs({ pageNum: page, pageSize, ...filters }),
  });

  const saveConfig = useMutation({
    mutationFn: (values: SystemConfigDraft) => editing
      ? api.updateConfig({ ...values, configId: editing.configId })
      : api.createConfig(values),
    onSuccess: () => {
      messageApi.success(editing ? '参数已更新' : '参数已创建');
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['system', 'configs'] });
    },
    onError: () => messageApi.error('保存失败，请检查服务连接或输入内容。'),
  });

  const removeConfig = useMutation({
    mutationFn: (ids: number[]) => api.deleteConfigs(ids),
    onSuccess: () => {
      messageApi.success('参数已删除');
      setSelectedIds([]);
      queryClient.invalidateQueries({ queryKey: ['system', 'configs'] });
    },
    onError: () => messageApi.error('删除失败；内置参数不能删除。'),
  });

  const refreshCache = useMutation({
    mutationFn: () => api.refreshCache(),
    onSuccess: () => messageApi.success('参数缓存已刷新'),
    onError: () => messageApi.error('刷新缓存失败。'),
  });

  const exportConfigs = useMutation({
    mutationFn: () => api.exportConfigs(filters),
    onSuccess: (blob) => saveDownloadedFile(blob, `system-configs-${Date.now()}.xlsx`),
    onError: () => messageApi.error('参数导出失败。'),
  });

  const openConfig = async (item?: SystemConfig) => {
    if (item) {
      const detail = await api.getConfig(item.configId);
      setEditing(detail);
      configForm.setFieldsValue({
        configName: detail.configName,
        configKey: detail.configKey,
        configValue: detail.configValue,
        configType: detail.configType,
        remark: detail.remark ?? undefined,
      });
    } else {
      setEditing(null);
      configForm.setFieldsValue({ configName: '', configKey: '', configValue: '', configType: 'N', remark: '' });
    }
    setModalOpen(true);
  };

  const rows = configsQuery.data?.rows ?? [];
  const selectedConfig = rows.find((item) => item.configId === selectedIds[0]);
  const allColumns: TableProps<SystemConfig>['columns'] = [
    { title: '参数编号', dataIndex: 'configId', key: 'configId', width: 90, align: 'center' },
    { title: '参数名称', dataIndex: 'configName', key: 'configName', ellipsis: true },
    { title: '参数键名', dataIndex: 'configKey', key: 'configKey', ellipsis: true },
    { title: '参数键值', dataIndex: 'configValue', key: 'configValue', ellipsis: true },
    {
      title: '系统内置',
      dataIndex: 'configType',
      key: 'configType',
      width: 100,
      align: 'center',
      render: (value) => <Tag color={value === 'Y' ? 'processing' : 'default'}>{value === 'Y' ? '是' : '否'}</Tag>,
    },
    { title: '创建时间', dataIndex: 'createTime', key: 'createTime', width: 170 },
    { title: '备注', dataIndex: 'remark', key: 'remark', ellipsis: true, render: (value) => value || '—' },
    {
      title: '操作',
      key: 'actions',
      fixed: 'right',
      width: 128,
      align: 'center',
      render: (_, item) => (
        <Space size="small">
          {canEdit ? <Button type="link" icon={<EditOutlined />} title="修改参数" aria-label={`修改${item.configName}`} onClick={() => void openConfig(item)} /> : null}
          {canRemove ? (
            <Popconfirm title="删除参数" description={item.configType === 'Y' ? '内置参数不能删除。' : `确定删除“${item.configName}”吗？`} okText="删除" cancelText="取消" okButtonProps={{ danger: true }} disabled={item.configType === 'Y'} onConfirm={() => removeConfig.mutateAsync([item.configId])}>
              <Button type="link" danger icon={<DeleteOutlined />} title="删除参数" aria-label={`删除${item.configName}`} disabled={item.configType === 'Y'} />
            </Popconfirm>
          ) : null}
        </Space>
      ),
    },
  ];
  const columns = allColumns.filter((column) => column.key === 'actions' || visibleKeys.has(String(column.key)));

  return (
    <PermissionGuard permission="system:config:list">
      {contextHolder}
      <RuoyiPage
        title="参数设置"
        description="维护系统运行参数与账号策略，内置参数保留删除保护。"
        error={configsQuery.isError ? '数据加载失败，请检查连接后重试。' : undefined}
        onRetry={() => { void configsQuery.refetch(); }}
        selectedCount={selectedIds.length}
        showSearch={showSearch}
        search={
          <Form<SearchFields> form={queryForm} layout="inline" onFinish={(values) => { setPage(1); setFilters(values); }}>
            <Form.Item label="参数名称" name="configName"><Input allowClear placeholder="请输入参数名称" prefix={<SearchOutlined />} /></Form.Item>
            <Form.Item label="参数键名" name="configKey"><Input allowClear placeholder="请输入参数键名" /></Form.Item>
            <Form.Item label="系统内置" name="configType"><Select allowClear placeholder="系统内置" options={[{ label: '是', value: 'Y' }, { label: '否', value: 'N' }]} /></Form.Item>
            <Form.Item label="开始日期" name="beginTime"><Input allowClear placeholder="YYYY-MM-DD" /></Form.Item>
            <Form.Item label="结束日期" name="endTime"><Input allowClear placeholder="YYYY-MM-DD" /></Form.Item>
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
            {canAdd ? <Button type="primary" icon={<PlusOutlined />} size="small" onClick={() => void openConfig()}>新增</Button> : null}
            {canEdit ? <Button icon={<EditOutlined />} size="small" disabled={selectedIds.length !== 1 || !selectedConfig} onClick={() => selectedConfig && void openConfig(selectedConfig)}>修改</Button> : null}
            {canRemove ? (
              <Popconfirm title="删除参数" description={`确定删除选中的 ${selectedIds.length} 个参数吗？内置参数不能删除。`} okText="删除" cancelText="取消" okButtonProps={{ danger: true }} disabled={selectedIds.length === 0} onConfirm={() => selectedIds.length > 0 && removeConfig.mutateAsync(selectedIds)}>
                <Button danger icon={<DeleteOutlined />} size="small" disabled={selectedIds.length === 0}>删除</Button>
              </Popconfirm>
            ) : null}
            {canExport ? <Button icon={<DownloadOutlined />} loading={exportConfigs.isPending} size="small" onClick={() => exportConfigs.mutate()}>导出</Button> : null}
            {canRemove ? <Button icon={<ReloadOutlined />} loading={refreshCache.isPending} size="small" onClick={() => refreshCache.mutate()}>刷新缓存</Button> : null}
          </>
        }
        rightToolbar={<RuoyiRightToolbar showSearch={showSearch} onToggleSearch={() => setShowSearch((value) => !value)} onRefresh={() => configsQuery.refetch()} columns={columnConfig} visibleKeys={visibleKeys} onVisibleKeysChange={setVisibleKeys} />}
      >
        
        <Table<SystemConfig>
          rowKey="configId"
          columns={columns}
          dataSource={rows}
          loading={configsQuery.isLoading || configsQuery.isFetching}
          locale={{ emptyText: '暂无参数数据' }}
          rowSelection={{ columnWidth: 48, getCheckboxProps: (record) => ({ name: 'row-selection', 'aria-label': `选择 ${record.configName}` }), selectedRowKeys: selectedIds, onChange: (keys) => setSelectedIds(keys.map(Number)) }}
          pagination={{ current: page, pageSize, total: configsQuery.data?.total ?? 0, onChange: setPage, showSizeChanger: false }}
          scroll={{ x: 980 }}
        />
      </RuoyiPage>

      <Modal className="ruoyi-dialog" title={editing ? '编辑参数' : '新建参数'} open={modalOpen} width={560} destroyOnHidden forceRender okText="确定" cancelText="取消" confirmLoading={saveConfig.isPending} onCancel={() => setModalOpen(false)} onOk={() => configForm.submit()}>
        <Form<SystemConfigDraft> className="ruoyi-dialog-form" form={configForm} layout="vertical" onFinish={(values) => saveConfig.mutate(values)}>
          <h3 className="ruoyi-dialog__section-title">参数定义</h3>
          <Form.Item name="configName" label="参数名称" rules={[{ required: true, message: '请输入参数名称' }]}><Input maxLength={100} /></Form.Item>
          <Form.Item name="configKey" label="参数键名" rules={[{ required: true, pattern: /^[a-zA-Z][a-zA-Z0-9_.:-]*$/, message: '参数键名需以字母开头，可包含字母、数字、点、下划线、冒号和短横线' }]}><Input maxLength={100} /></Form.Item>
          <Form.Item name="configValue" label="参数键值" rules={[{ required: true, message: '请输入参数键值' }]}><Input.TextArea rows={3} maxLength={500} showCount /></Form.Item>
          <h3 className="ruoyi-dialog__section-title">管理属性</h3>
          <Form.Item name="configType" label="系统内置"><Select options={[{ label: '是', value: 'Y' }, { label: '否', value: 'N' }]} /></Form.Item>
          <Form.Item name="remark" label="备注"><Input.TextArea rows={3} maxLength={500} /></Form.Item>
          <Typography.Text type="secondary">参数值不得填写数据库密码、Token、密钥或外部系统凭据。</Typography.Text>
        </Form>
      </Modal>
    </PermissionGuard>
  );
}
