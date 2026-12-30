import { ClipboardCheck, Download, Eye, RefreshCw, ShieldAlert } from 'lucide-react';
import {
  Alert,
  Button,
  Descriptions,
  Drawer,
  Empty,
  Input,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
  message,
  type TableColumnsType,
} from 'antd';
import dayjs from 'dayjs';
import { useMemo, useState } from 'react';

import {
  referenceWorkflowCases,
  referenceWorkflowRiskLabels,
  referenceWorkflowStatusLabels,
  type ReferenceWorkflowCase,
  type ReferenceWorkflowFilter,
  type ReferenceWorkflowRisk,
  type ReferenceWorkflowStatus,
} from '../model/business-workflow';

const defaultFilter: ReferenceWorkflowFilter = {
  keyword: '',
  status: 'all',
  risk: 'all',
};

const statusColors: Record<ReferenceWorkflowStatus, string> = {
  draft: 'default',
  pending: 'processing',
  approved: 'success',
  rejected: 'error',
};

const riskColors: Record<ReferenceWorkflowRisk, string> = {
  low: 'success',
  medium: 'warning',
  high: 'error',
};

export function ReferenceBusinessWorkflowExample() {
  const [messageApi, messageContext] = message.useMessage();
  const [cases, setCases] = useState(referenceWorkflowCases);
  const [filter, setFilter] = useState(defaultFilter);
  const [keywordInput, setKeywordInput] = useState('');
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [canReview, setCanReview] = useState(true);
  const [detailCase, setDetailCase] = useState<ReferenceWorkflowCase>();

  const filteredCases = useMemo(() => {
    const keyword = filter.keyword.trim().toLocaleLowerCase();
    return cases.filter((item) => {
      const matchesKeyword =
        !keyword ||
        [item.title, item.applicant, item.department].some((value) =>
          value.toLocaleLowerCase().includes(keyword),
        );
      const matchesStatus = filter.status === 'all' || item.status === filter.status;
      const matchesRisk = filter.risk === 'all' || item.risk === filter.risk;
      return matchesKeyword && matchesStatus && matchesRisk;
    });
  }, [cases, filter]);

  const summary = useMemo(
    () => ({
      pending: cases.filter((item) => item.status === 'pending').length,
      highRisk: cases.filter((item) => item.risk === 'high').length,
      approvedAmount: cases
        .filter((item) => item.status === 'approved')
        .reduce((total, item) => total + item.amount, 0),
    }),
    [cases],
  );

  function applySearch() {
    setFilter((current) => ({ ...current, keyword: keywordInput }));
  }

  function resetFilter() {
    setKeywordInput('');
    setFilter(defaultFilter);
    setSelectedRowKeys([]);
  }

  function reviewSelected(status: Extract<ReferenceWorkflowStatus, 'approved' | 'rejected'>) {
    const pendingIds = new Set(
      cases
        .filter((item) => selectedRowKeys.includes(item.id) && item.status === 'pending')
        .map((item) => item.id),
    );
    setCases((current) =>
      current.map((item) => (pendingIds.has(item.id) ? { ...item, status } : item)),
    );
    setSelectedRowKeys([]);
    messageApi.success(status === 'approved' ? '已批量通过待审核记录' : '已批量驳回待审核记录');
  }

  function exportFiltered() {
    messageApi.success(`已提交导出任务，范围为 ${filteredCases.length} 条筛选结果`);
  }

  const columns: TableColumnsType<ReferenceWorkflowCase> = [
    {
      title: '申请事项',
      dataIndex: 'title',
      ellipsis: true,
      render: (value: string, item) => (
        <Button
          type="link"
          className="reference-examples__link-button"
          icon={<Eye size={14} aria-hidden="true" />}
          onClick={() => setDetailCase(item)}
        >
          {value}
        </Button>
      ),
    },
    { title: '申请人', dataIndex: 'applicant', width: 96, responsive: ['sm'] },
    { title: '部门', dataIndex: 'department', width: 140, responsive: ['md'] },
    {
      title: '预算',
      dataIndex: 'amount',
      width: 120,
      align: 'right',
      render: (value: number) => `¥${value.toLocaleString('zh-CN')}`,
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 96,
      render: (value: ReferenceWorkflowStatus) => (
        <Tag color={statusColors[value]}>{referenceWorkflowStatusLabels[value]}</Tag>
      ),
    },
    {
      title: '风险',
      dataIndex: 'risk',
      width: 96,
      render: (value: ReferenceWorkflowRisk) => (
        <Tag color={riskColors[value]}>{referenceWorkflowRiskLabels[value]}</Tag>
      ),
    },
    {
      title: '提交时间',
      dataIndex: 'submittedAt',
      width: 160,
      responsive: ['lg'],
      render: (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm'),
    },
  ];

  const selectedPendingCount = cases.filter(
    (item) => selectedRowKeys.includes(item.id) && item.status === 'pending',
  ).length;

  return (
    <div className="reference-examples__stack">
      {messageContext}
      <Alert
        showIcon
        type="info"
        title="业务流程样例"
        description="覆盖复杂筛选、指标摘要、批量审核、详情抽屉、导出任务和只读权限；正式业务需替换为后端接口、真实权限码和领域字段。"
      />
      <div className="reference-examples__metric-grid" aria-label="流程摘要">
        <Statistic
          title="待审核"
          value={summary.pending}
          suffix="项"
          prefix={<ClipboardCheck size={14} aria-hidden="true" />}
        />
        <Statistic
          title="高风险"
          value={summary.highRisk}
          suffix="项"
          prefix={<ShieldAlert size={14} aria-hidden="true" />}
        />
        <Statistic
          title="已通过预算"
          value={summary.approvedAmount}
          prefix="¥"
          groupSeparator=","
        />
      </div>
      <div className="reference-examples__toolbar">
        <Input
          allowClear
          value={keywordInput}
          placeholder="搜索事项、申请人、部门"
          onChange={(event) => setKeywordInput(event.target.value)}
          onPressEnter={applySearch}
        />
        <Select
          value={filter.risk}
          aria-label="风险筛选"
          onChange={(risk) => setFilter((current) => ({ ...current, risk }))}
          options={[
            { value: 'all', label: '全部风险' },
            { value: 'low', label: '低风险' },
            { value: 'medium', label: '中风险' },
            { value: 'high', label: '高风险' },
          ]}
        />
        <Space wrap>
          <Button type="primary" onClick={applySearch}>
            查询
          </Button>
          <Button icon={<RefreshCw size={14} aria-hidden="true" />} onClick={resetFilter}>
            重置
          </Button>
          <Button icon={<Download size={14} aria-hidden="true" />} onClick={exportFiltered}>
            导出
          </Button>
        </Space>
      </div>
      <div className="reference-examples__workflow-actions">
        <Segmented
          value={filter.status}
          aria-label="审核状态筛选"
          onChange={(status) =>
            setFilter((current) => ({
              ...current,
              status: status as ReferenceWorkflowFilter['status'],
            }))
          }
          options={[
            { value: 'all', label: '全部' },
            { value: 'pending', label: '待审核' },
            { value: 'approved', label: '已通过' },
            { value: 'rejected', label: '已驳回' },
            { value: 'draft', label: '草稿' },
          ]}
        />
        <Space wrap>
          <Button onClick={() => setCanReview((current) => !current)}>
            {canReview ? '切换为只读' : '恢复审核权限'}
          </Button>
          <Popconfirm
            title="确认批量通过？"
            description="只会处理当前选中的待审核记录。"
            okText="通过"
            cancelText="取消"
            disabled={!canReview || selectedPendingCount === 0}
            onConfirm={() => reviewSelected('approved')}
          >
            <Button type="primary" disabled={!canReview || selectedPendingCount === 0}>
              批量通过
            </Button>
          </Popconfirm>
          <Popconfirm
            title="确认批量驳回？"
            description="只会处理当前选中的待审核记录。"
            okText="驳回"
            cancelText="取消"
            okButtonProps={{ danger: true }}
            disabled={!canReview || selectedPendingCount === 0}
            onConfirm={() => reviewSelected('rejected')}
          >
            <Button danger disabled={!canReview || selectedPendingCount === 0}>
              批量驳回
            </Button>
          </Popconfirm>
        </Space>
      </div>
      {!canReview ? (
        <Alert showIcon type="warning" title="当前为只读权限" description="审批按钮隐藏在权限之后，真实业务还必须依赖后端鉴权。" />
      ) : null}
      <Table<ReferenceWorkflowCase>
        rowKey="id"
        columns={columns}
        dataSource={filteredCases}
        rowSelection={{
          selectedRowKeys,
          getCheckboxProps: (item) => ({
            disabled: !canReview || item.status !== 'pending',
            name: item.title,
          }),
          onChange: setSelectedRowKeys,
        }}
        locale={{
          emptyText: (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无符合条件的审批记录" />
          ),
        }}
        pagination={{ pageSize: 5, showTotal: (total) => `共 ${total} 条` }}
      />
      <Typography.Paragraph type="secondary">
        正式开发时把本样例拆成模块 model、api、hooks、components，并用业务权限码控制入口和按钮。
      </Typography.Paragraph>
      <Drawer
        open={Boolean(detailCase)}
        title="审批详情"
        size="min(720px, calc(100vw - 24px))"
        onClose={() => setDetailCase(undefined)}
      >
        {detailCase ? (
          <Descriptions bordered column={1} size="small">
            <Descriptions.Item label="申请事项">{detailCase.title}</Descriptions.Item>
            <Descriptions.Item label="申请人">{detailCase.applicant}</Descriptions.Item>
            <Descriptions.Item label="部门">{detailCase.department}</Descriptions.Item>
            <Descriptions.Item label="预算">
              ¥{detailCase.amount.toLocaleString('zh-CN')}
            </Descriptions.Item>
            <Descriptions.Item label="状态">
              {referenceWorkflowStatusLabels[detailCase.status]}
            </Descriptions.Item>
            <Descriptions.Item label="风险">
              {referenceWorkflowRiskLabels[detailCase.risk]}
            </Descriptions.Item>
            <Descriptions.Item label="提交时间">
              {dayjs(detailCase.submittedAt).format('YYYY-MM-DD HH:mm')}
            </Descriptions.Item>
            <Descriptions.Item label="备注">{detailCase.remark}</Descriptions.Item>
          </Descriptions>
        ) : null}
      </Drawer>
    </div>
  );
}
