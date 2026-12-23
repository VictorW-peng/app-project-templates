import { DeleteOutlined, DownloadOutlined, ReloadOutlined, SearchOutlined, UnlockOutlined } from '@ant-design/icons';
import { Button, Form, Input, Popconfirm, Select, Space, Table, Tag, message } from 'antd';
import type { TableProps } from 'antd';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { PermissionGuard } from '../../shared/components/permission-guard/PermissionGuard';
import { RuoyiPage, RuoyiRightToolbar, useRuoyiColumns } from '../../shared/components/ruoyi-page/RuoyiPage';
import { saveDownloadedFile } from '../../shared/api/download-file';
import { useAppRuntime } from '../../shared/hooks/use-app-runtime';
import { useCan } from '../../shared/hooks/use-permission';
import { createLogApi, type LoginLog } from './api/log-api';
import './monitor.css';

const initialColumns = [
  { key: 'userName', label: '用户账号', visible: true },
  { key: 'ipaddr', label: '登录地址', visible: true },
  { key: 'loginLocation', label: '登录地点', visible: true },
  { key: 'browser', label: '浏览器', visible: true },
  { key: 'os', label: '操作系统', visible: true },
  { key: 'status', label: '登录状态', visible: true },
  { key: 'msg', label: '操作信息', visible: true },
  { key: 'loginTime', label: '登录日期', visible: true },
];

export function LoginLogsPage() {
  const runtime = useAppRuntime();
  const api = createLogApi(runtime.apiClient);
  const queryClient = useQueryClient();
  const [messageApi, contextHolder] = message.useMessage();
  const [queryForm] = Form.useForm();
  const [page, setPage] = useState(1);
  const [showSearch, setShowSearch] = useState(true);
  const [filters, setFilters] = useState<Record<string, unknown>>({});
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const { columns: columnConfig, visibleKeys, setVisibleKeys } = useRuoyiColumns(initialColumns);
  const canRemove = useCan('monitor:logininfor:remove');
  const canUnlock = useCan('monitor:logininfor:unlock');
  const canExport = useCan('monitor:logininfor:export');
  const query = useQuery({ queryKey: ['monitor', 'login-logs', page, filters], queryFn: () => api.listLogins({ pageNum: page, pageSize: 20, ...filters }) });
  const remove = useMutation({ mutationFn: (ids: number[]) => api.deleteLogins(ids), onSuccess: () => { setSelectedIds([]); messageApi.success('登录日志已删除'); queryClient.invalidateQueries({ queryKey: ['monitor', 'login-logs'] }); } });
  const clean = useMutation({ mutationFn: () => api.cleanLogins(), onSuccess: () => { messageApi.success('登录日志已清空'); queryClient.invalidateQueries({ queryKey: ['monitor', 'login-logs'] }); } });
  const unlock = useMutation({ mutationFn: (userName: string) => api.unlockUser(userName), onSuccess: () => messageApi.success('账号登录锁定已解除') });
  const exportLogs = useMutation({ mutationFn: () => api.exportLogins(filters), onSuccess: (blob) => saveDownloadedFile(blob, `login-logs-${Date.now()}.xlsx`), onError: () => messageApi.error('登录日志导出失败。') });
  const allColumns: TableProps<LoginLog>['columns'] = [
    { title: '用户账号', dataIndex: 'userName', key: 'userName', width: 130 },
    { title: '登录地址', dataIndex: 'ipaddr', key: 'ipaddr', width: 150 },
    { title: '登录地点', dataIndex: 'loginLocation', key: 'loginLocation', width: 150, render: (value) => value || '—' },
    { title: '浏览器', dataIndex: 'browser', key: 'browser', width: 130, render: (value) => value || '—' },
    { title: '操作系统', dataIndex: 'os', key: 'os', width: 150, render: (value) => value || '—' },
    { title: '登录状态', dataIndex: 'status', key: 'status', width: 90, render: (value) => <Tag color={value === '0' ? 'success' : 'error'}>{value === '0' ? '成功' : '失败'}</Tag> },
    { title: '操作信息', dataIndex: 'msg', key: 'msg', ellipsis: true },
    { title: '登录日期', dataIndex: 'loginTime', key: 'loginTime', width: 170 },
    { title: '操作', key: 'actions', fixed: 'right', width: 80, render: (_, item) => canUnlock ? <Button type="link" icon={<UnlockOutlined />} title="解除登录锁定" aria-label={`解锁${item.userName}`} onClick={() => unlock.mutate(item.userName)} /> : null },
  ];
  const columns = allColumns.filter((column) => column.key === 'actions' || visibleKeys.has(String(column.key)));
  return (
    <PermissionGuard permission="monitor:logininfor:list">
      {contextHolder}
      <RuoyiPage
        title="登录日志"
        description="查询账号登录记录、访问来源与登录结果，按权限处理账号锁定。"
        error={query.isError ? '数据加载失败，请检查连接后重试。' : undefined}
        onRetry={() => { void query.refetch(); }}
        selectedCount={selectedIds.length}
        showSearch={showSearch}
        search={
        <Form form={queryForm} layout="inline" onFinish={(values) => { setPage(1); setFilters(values); }}>
          <Form.Item label="登录地址" name="ipaddr"><Input allowClear placeholder="请输入登录地址" /></Form.Item>
          <Form.Item label="用户名称" name="userName"><Input allowClear prefix={<SearchOutlined />} placeholder="请输入用户名称" /></Form.Item>
          <Form.Item label="状态" name="status"><Select allowClear placeholder="登录状态" options={[{ label: '成功', value: '0' }, { label: '失败', value: '1' }]} /></Form.Item>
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
            {canRemove ? <Popconfirm title="清空所有登录日志？" description="该操作不可撤销。" okButtonProps={{ danger: true }} onConfirm={() => clean.mutateAsync()}><Button danger size="small">清空</Button></Popconfirm> : null}
            {canExport ? <Button icon={<DownloadOutlined />} loading={exportLogs.isPending} size="small" onClick={() => exportLogs.mutate()}>导出</Button> : null}
          </>
        }
        rightToolbar={<RuoyiRightToolbar showSearch={showSearch} onToggleSearch={() => setShowSearch((value) => !value)} onRefresh={() => query.refetch()} columns={columnConfig} visibleKeys={visibleKeys} onVisibleKeysChange={setVisibleKeys} />}
      >
        <Table rowKey="infoId" columns={columns} dataSource={query.data?.rows ?? []} loading={query.isLoading || query.isFetching} rowSelection={{ columnWidth: 48, getCheckboxProps: (record) => ({ name: 'row-selection', 'aria-label': `选择 ${record.userName}` }), selectedRowKeys: selectedIds, onChange: (keys) => setSelectedIds(keys.map(Number)) }} pagination={{ current: page, pageSize: 20, total: query.data?.total ?? 0, onChange: setPage, showSizeChanger: false }} scroll={{ x: 1150 }} />
      </RuoyiPage>
    </PermissionGuard>
  );
}
