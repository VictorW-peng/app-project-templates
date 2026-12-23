import { Alert, Button, Card, Progress, Space, Steps, Typography } from 'antd';
import { useEffect, useState } from 'react';

type TaskState = 'idle' | 'running' | 'completed' | 'cancelled';

export function ReferenceAsyncTaskExample() {
  const [state, setState] = useState<TaskState>('idle');
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (state !== 'running') return;
    const timer = window.setInterval(() => {
      setProgress((current) => {
        const next = Math.min(current + 10, 100);
        if (next === 100) setState('completed');
        return next;
      });
    }, 300);
    return () => window.clearInterval(timer);
  }, [state]);

  function start() {
    setProgress(0);
    setState('running');
  }

  function cancel() {
    setState('cancelled');
  }

  const currentStep = progress < 30 ? 0 : progress < 80 ? 1 : 2;

  return (
    <div className="reference-examples__stack">
      <Alert
        showIcon
        type="info"
        title="长时间 AI 任务样例"
        description="真实业务应由提交接口返回任务 ID，再通过 Query 轮询状态；页面关闭时停止轮询，但不要自动取消服务端任务。"
      />
      <Card title="文档分析任务">
        <Space orientation="vertical" size="large" className="reference-examples__full-width">
          <Steps
            current={currentStep}
            status={state === 'cancelled' ? 'error' : state === 'completed' ? 'finish' : 'process'}
            items={[{ title: '上传文档' }, { title: 'AI 分析' }, { title: '生成结果' }]}
          />
          <Progress
            percent={progress}
            status={
              state === 'cancelled' ? 'exception' : state === 'completed' ? 'success' : 'active'
            }
          />
          <Typography.Text>
            {state === 'idle' && '等待提交任务。'}
            {state === 'running' && 'AI 正在分析，请稍候…'}
            {state === 'completed' && '分析完成，可以查看或导出结果。'}
            {state === 'cancelled' && '任务已取消，可以重新提交。'}
          </Typography.Text>
          <Space>
            <Button type="primary" disabled={state === 'running'} onClick={start}>
              {state === 'completed' ? '重新分析' : '开始分析'}
            </Button>
            <Button danger disabled={state !== 'running'} onClick={cancel}>
              取消任务
            </Button>
          </Space>
        </Space>
      </Card>
    </div>
  );
}
