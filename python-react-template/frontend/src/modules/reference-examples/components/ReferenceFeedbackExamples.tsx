import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Result,
  Row,
  Skeleton,
  Space,
  Tag,
  Typography,
} from 'antd';

export function ReferenceFeedbackExamples() {
  return (
    <div className="reference-examples__stack">
      <Alert
        showIcon
        type="info"
        title="关键状态必须显式设计"
        description="业务页面至少覆盖加载、空数据、错误、无权限和禁用状态，不向用户暴露原始后端异常。"
      />
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}>
          <Card title="加载状态">
            <Skeleton active paragraph={{ rows: 3 }} />
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card title="空数据状态">
            <Empty description="暂无分析记录">
              <Button type="primary">创建第一条任务</Button>
            </Empty>
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card title="错误状态">
            <Alert
              showIcon
              type="error"
              title="数据加载失败"
              description="网络连接异常，请稍后重试。"
              action={<Button>重新加载</Button>}
            />
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card title="无权限状态">
            <Result
              status="403"
              title="暂无访问权限"
              subTitle="请联系应用负责人或平台管理员开通权限。"
              extra={<Button>返回上一页</Button>}
            />
          </Card>
        </Col>
      </Row>
      <Card title="统一状态标签">
        <Space wrap>
          <Tag color="success">已发布</Tag>
          <Tag color="processing">处理中</Tag>
          <Tag color="warning">待审核</Tag>
          <Tag color="error">失败</Tag>
          <Tag>已下架</Tag>
          <Typography.Text type="secondary">标签文案保持 2 到 4 个中文字。</Typography.Text>
        </Space>
      </Card>
    </div>
  );
}
