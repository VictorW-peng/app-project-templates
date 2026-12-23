import { Alert, Table, Tag, type TableColumnsType } from 'antd';

interface MatrixRow {
  key: string;
  scenario: string;
  permission: string;
  backendCode: string;
  frontendBehavior: string;
}

const rows: MatrixRow[] = [
  {
    key: 'page-view',
    scenario: '页面入口',
    permission: 'business:demo:list',
    backendCode: 'permission_denied',
    frontendBehavior: '隐藏菜单入口；直接访问路由时展示无权访问状态。',
  },
  {
    key: 'create',
    scenario: '新增保存',
    permission: 'business:demo:add',
    backendCode: 'validation_error',
    frontendBehavior: '按钮按权限禁用；字段错误落到表单项，保留用户输入。',
  },
  {
    key: 'update',
    scenario: '编辑提交',
    permission: 'business:demo:edit',
    backendCode: 'conflict',
    frontendBehavior: '提示数据已被他人修改，引导刷新后重试。',
  },
  {
    key: 'delete',
    scenario: '删除记录',
    permission: 'business:demo:remove',
    backendCode: 'resource_in_use',
    frontendBehavior: '危险按钮二次确认；失败时说明依赖关系，不泄露内部表名。',
  },
  {
    key: 'export',
    scenario: '导出数据',
    permission: 'business:demo:export',
    backendCode: 'rate_limited',
    frontendBehavior: '提交导出任务或下载文件；限流时提示稍后重试。',
  },
];

const columns: TableColumnsType<MatrixRow> = [
  { title: '场景', dataIndex: 'scenario', width: 120 },
  {
    title: '权限码',
    dataIndex: 'permission',
    width: 180,
    render: (value: string) => <Tag>{value}</Tag>,
  },
  {
    title: '后端错误码',
    dataIndex: 'backendCode',
    width: 160,
    render: (value: string) => <Tag color="processing">{value}</Tag>,
  },
  { title: '前端表现', dataIndex: 'frontendBehavior' },
];

export function ReferencePermissionErrorMatrix() {
  return (
    <div className="reference-examples__stack">
      <Alert
        showIcon
        type="info"
        title="权限和异常矩阵样例"
        description="正式业务开发时，菜单、按钮、后端注解和测试必须使用同一个权限码；异常按稳定 errorCode 映射成用户可理解文案。"
      />
      <Table<MatrixRow>
        rowKey="key"
        columns={columns}
        dataSource={rows}
        pagination={false}
        scroll={{ x: 760 }}
      />
    </div>
  );
}
