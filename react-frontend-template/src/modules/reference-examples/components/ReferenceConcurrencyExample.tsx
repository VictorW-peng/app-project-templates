import { Alert, Button, Card, Divider, Form, Input, Space, Typography } from 'antd';
import { useState } from 'react';

interface WorkItem {
  id: number;
  title: string;
  owner: string;
  version: number;
}

const initialItem: WorkItem = {
  id: 1001,
  title: '供应链指标日报',
  owner: '王宁',
  version: 1,
};

export function ReferenceConcurrencyExample() {
  const [serverItem, setServerItem] = useState<WorkItem>(initialItem);
  const [editItem, setEditItem] = useState({ title: initialItem.title, owner: initialItem.owner });
  const [editVersion, setEditVersion] = useState(initialItem.version);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string>();
  const [lastError, setLastError] = useState<string>();

  async function save() {
    setLoading(true);
    setFeedback(undefined);
    setLastError(undefined);
    await new Promise((resolve) => window.setTimeout(resolve, 380));

    if (editVersion !== serverItem.version) {
      setLoading(false);
      setLastError('当前版本号已变化，请先刷新后重试。');
      return;
    }

    const updated: WorkItem = {
      ...serverItem,
      title: editItem.title,
      owner: editItem.owner,
      version: serverItem.version + 1,
    };
    setServerItem(updated);
    setEditVersion(updated.version);
    setLoading(false);
    setFeedback('保存成功，服务端版本已递增。');
  }

  function externalModify() {
    const nextVersion = serverItem.version + 1;
    setServerItem({
      ...serverItem,
      owner: '外部同步进程',
      title: `${serverItem.title}-已被更新`,
      version: nextVersion,
    });
    setFeedback('模拟外部已更新该记录，请观察保存冲突。');
  }

  function reloadLatest() {
    setEditItem({ title: serverItem.title, owner: serverItem.owner });
    setEditVersion(serverItem.version);
    setFeedback('已刷新为服务端最新版本。');
    setLastError(undefined);
  }

  return (
    <div className="reference-examples__stack">
      <Alert
        showIcon
        type="warning"
        title="并发编辑冲突样例"
        description="提交前保留草稿版本，服务端版本变化时返回冲突并保留未提交输入，避免用户重复录入。"
      />
      <Card title="业务资源编辑">
        <Form layout="vertical">
          <Form.Item label="资源标题">
            <Input value={editItem.title} onChange={(event) => setEditItem((current) => ({ ...current, title: event.target.value }))} />
          </Form.Item>
          <Form.Item label="负责人">
            <Input value={editItem.owner} onChange={(event) => setEditItem((current) => ({ ...current, owner: event.target.value }))} />
          </Form.Item>
        </Form>
        <Space direction="vertical" size="middle" className="reference-examples__full-width">
          <Typography.Text type="secondary">当前提交版本：{editVersion}</Typography.Text>
          <Space>
            <Button type="primary" loading={loading} onClick={save}>
              提交修改
            </Button>
            <Button danger onClick={externalModify}>
              模拟外部修改（触发冲突）
            </Button>
            <Button onClick={reloadLatest}>刷新最新版本</Button>
          </Space>
          {feedback ? <Alert showIcon type="success" title={feedback} /> : null}
          {lastError ? <Alert showIcon type="error" title={lastError} /> : null}
          <Divider />
          <Typography.Text strong>服务端真实值</Typography.Text>
          <Typography.Paragraph>标题：{serverItem.title}</Typography.Paragraph>
          <Typography.Paragraph>负责人：{serverItem.owner}</Typography.Paragraph>
          <Typography.Paragraph>版本号：{serverItem.version}</Typography.Paragraph>
        </Space>
      </Card>
    </div>
  );
}
