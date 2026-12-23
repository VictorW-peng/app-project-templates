import { DeleteOutlined, DownloadOutlined, EyeOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { Button, Descriptions, Form, Input, Modal, Popconfirm, Select, Space, Table, Tag, Typography, message } from 'antd';
import type { TableProps } from 'antd';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { PermissionGuard } from '../../shared/components/permission-guard/PermissionGuard';
import { RuoyiPage, RuoyiRightToolbar, useRuoyiColumns } from '../../shared/components/ruoyi-page/RuoyiPage';
import { saveDownloadedFile } from '../../shared/api/download-file';
import { useAppRuntime } from '../../shared/hooks/use-app-runtime';
import { useCan } from '../../shared/hooks/use-permission';
import { createLogApi, type OperationLog } from './api/log-api';
import './monitor.css';

const initialColumns = [
  { key: 'title', label: '系统模块', visible: true },
  { key: 'businessType', label: '操作类型', visible: true },
  { key: 'operName', label: '操作人员', visible: true },
  { key: 'deptName', label: '部门名称', visible: true },
  { key: 'requestMethod', label: '请求方式', visible: true },
  { key: 'operIp', label: '主机地址', visible: true },
  { key: 'status', label: '操作状态', visible: true },
  { key: 'costTime', label: '消耗时间', visible: true },
  { key: 'operTime', label: '操作日期', visible: true },
];

export function OperationLogsPage() {
  const runtime = useAppRuntime();
  const api = createLogApi(runtime.apiClient);
  const queryClient = useQueryClient();
  const [messageApi, contextHolder] = message.useMessage();
  const [queryForm] = Form.useForm();
  const [page, setPage] = useState(1);
  const [showSearch, setShowSearch] = useState(true);
  const [filters, setFilters] = useState<Record<string, unknown>>({});
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [detail, setDetail] = useState<OperationLog | null>(null);
  const { columns: columnConfig, visibleKeys, setVisibleKeys } = useRuoyiColumns(initialColumns);
  const canRemove = useCan('monitor:operlog:remove');
  const canExport = useCan('monitor:operlog:export');
  const query = useQuery({
    queryKey: ['monitor', 'operation-logs', page, filters],
    queryFn: () => api.listOperations({ pageNum: page, pageSize: 20, ...filters }),
  });
  const remove = useMutation({
    mutationFn: (ids: number[]) => api.deleteOperations(ids),
    onSuccess: () => {
      setSelectedIds([]);
      messageApi.success('操作日志已删除');
      queryClient.invalidateQueries({ queryKey: ['monitor', 'operation-logs'] });
    },
  });
  const clean = useMutation({
    mutationFn: () => api.cleanOperations(),
    onSuccess: () => {
      messageApi.success('操作日志已清空');
      queryClient.invalidateQueries({ queryKey: ['monitor', 'operation-logs'] });
    },
  });
  const exportLogs = useMutation({
    mutationFn: () => api.exportOperations(filters),
    onSuccess: (blob) => saveDownloadedFile(blob, `operation-logs-${Date.now()}.xlsx`),
    onError: () => messageApi.error('操作日志导出失败。'),
  });
  const allColumns: TableProps<OperationLog>['columns'] = [
    { title: '系统模块', dataIndex: 'title', key: 'title', width: 120 },
    { title: '操作类型', dataIndex: 'businessType', key: 'businessType', width: 100, render: (value) => businessTypeLabels[value] ?? '其他' },
    { title: '操作人员', dataIndex: 'operName', key: 'operName', width: 120 },
    { title: '部门名称', dataIndex: 'deptName', key: 'deptName', width: 140, render: (value) => value || '—' },
    { title: '请求方式', dataIndex: 'requestMethod', key: 'requestMethod', width: 90, render: (value) => <Tag>{value}</Tag> },
    { title: '主机地址', dataIndex: 'operIp', key: 'operIp', width: 140 },
    { title: '操作状态', dataIndex: 'status', key: 'status', width: 90, render: (value) => <Tag color={value === 0 ? 'success' : 'error'}>{value === 0 ? '成功' : '异常'}</Tag> },
    { title: '消耗时间', dataIndex: 'costTime', key: 'costTime', width: 90, render: (value) => `${value ?? 0} ms` },
    { title: '操作日期', dataIndex: 'operTime', key: 'operTime', width: 170 },
    { title: '操作', key: 'actions', width: 72, fixed: 'right', render: (_, record) => <Button type="link" icon={<EyeOutlined />} aria-label="查看日志详情" onClick={() => setDetail(record)} /> },
  ];
  const columns = allColumns.filter((column) => column.key === 'actions' || visibleKeys.has(String(column.key)));
  return (
    <PermissionGuard permission="monitor:operlog:list">
      {contextHolder}
      <RuoyiPage
        title="操作日志"
        description="按模块、操作人和执行状态查询审计记录，查看请求与处理详情。"
        error={query.isError ? '数据加载失败，请检查连接后重试。' : undefined}
        onRetry={() => { void query.refetch(); }}
        selectedCount={selectedIds.length}
        showSearch={showSearch}
        search={
        <Form form={queryForm} layout="inline" onFinish={(values) => { setPage(1); setFilters(values); }}>
          <Form.Item label="系统模块" name="title"><Input allowClear prefix={<SearchOutlined />} placeholder="请输入系统模块" /></Form.Item>
          <Form.Item label="操作人员" name="operName"><Input allowClear placeholder="请输入操作人员" /></Form.Item>
          <Form.Item label="操作类型" name="businessType"><Select allowClear placeholder="操作类型" options={Object.entries(businessTypeLabels).map(([value, label]) => ({ value: Number(value), label }))} /></Form.Item>
          <Form.Item label="状态" name="status"><Select allowClear placeholder="操作状态" options={[{ label: '成功', value: 0 }, { label: '异常', value: 1 }]} /></Form.Item>
          <Form.Item>
            <Space size={8}>
              <Button htmlType="submit" icon={<SearchOutlined />} size="small">搜索</Button>
              <Button icon={<ReloadOutlined />} size="small" onClick={() => { queryForm.resetFields(); setFilters({}); setPage(1); }}>重置</Button>
            </Space>
          </Form.Item>
        </Form>
        }
        actions={
          <>
            {canRemove ? <Popconfirm title="删除选中的日志？" description="删除后无法恢复。" okText="删除" cancelText="取消" okButtonProps={{ danger: true }} disabled={!selectedIds.length} onConfirm={() => remove.mutateAsync(selectedIds)}><Button danger disabled={!selectedIds.length} loading={remove.isPending} icon={<DeleteOutlined />} size="small">删除</Button></Popconfirm> : null}
            {canRemove ? <Popconfirm title="清空所有操作日志？" description="该操作不可撤销。" okButtonProps={{ danger: true }} onConfirm={() => clean.mutateAsync()}><Button danger size="small">清空</Button></Popconfirm> : null}
            {canExport ? <Button icon={<DownloadOutlined />} loading={exportLogs.isPending} size="small" onClick={() => exportLogs.mutate()}>导出</Button> : null}
          </>
        }
        rightToolbar={<RuoyiRightToolbar showSearch={showSearch} onToggleSearch={() => setShowSearch((value) => !value)} onRefresh={() => query.refetch()} columns={columnConfig} visibleKeys={visibleKeys} onVisibleKeysChange={setVisibleKeys} />}
      >
        <Table rowKey="operId" columns={columns} dataSource={query.data?.rows ?? []} loading={query.isLoading || query.isFetching} rowSelection={{ columnWidth: 48, getCheckboxProps: (record) => ({ name: 'row-selection', 'aria-label': `选择 ${record.title}` }), selectedRowKeys: selectedIds, onChange: (keys) => setSelectedIds(keys.map(Number)) }} pagination={{ current: page, pageSize: 20, total: query.data?.total ?? 0, onChange: setPage, showSizeChanger: false }} scroll={{ x: 1250 }} />
      </RuoyiPage>
      <Modal className="ruoyi-dialog" title="操作日志详情" open={Boolean(detail)} width={720} footer={null} onCancel={() => setDetail(null)}>
        {detail ? <Descriptions className="monitor-page__details" bordered column={1} items={[
          { key: 'module', label: '模块', children: detail.title },
          { key: 'method', label: '调用方法', children: detail.method },
          { key: 'url', label: '请求地址', children: detail.operUrl },
          { key: 'operator', label: '操作人员', children: `${detail.operName} / ${detail.deptName || '—'}` },
          { key: 'location', label: '访问位置', children: `${detail.operIp} ${detail.operLocation || ''}` },
          { key: 'params', label: '请求参数', children: <Typography.Paragraph className="monitor-page__payload" copyable>{detail.operParam || '—'}</Typography.Paragraph> },
          { key: 'result', label: '返回结果', children: <Typography.Paragraph className="monitor-page__payload" copyable>{detail.jsonResult || '—'}</Typography.Paragraph> },
          { key: 'error', label: '错误信息', children: detail.errorMsg || '—' },
        ]} /> : null}
      </Modal>
    </PermissionGuard>
  );
}

const businessTypeLabels: Record<number, string> = { 0: '其他', 1: '新增', 2: '修改', 3: '删除', 4: '授权', 5: '导出', 6: '导入', 7: '强退', 9: '清空' };
