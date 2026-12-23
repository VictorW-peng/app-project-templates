import { Alert, Button, Card, Progress, Space, Steps, Typography } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';

type TaskPhase = 'idle' | 'submitting' | 'running' | 'completed' | 'failed' | 'cancelled' | 'timeout';

interface TaskStatusResponse {
  taskId: string;
  percent: number;
  status: 'running' | 'completed' | 'failed';
  message: string;
}

function createTaskId(): string {
  return `task-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

function fakeSubmitTask(): Promise<{ taskId: string; startedAt: number }> {
  return new Promise((resolve) => {
    window.setTimeout(() => {
      resolve({ taskId: createTaskId(), startedAt: Date.now() });
    }, 450);
  });
}

function fakeFetchTask(taskId: string, startedAt: number, elapsedMs: number): TaskStatusResponse {
  const percent = Math.min(Math.floor((elapsedMs / 16000) * 100), 100);
  if (percent >= 100) {
    if (taskId.endsWith('0')) {
      return {
        taskId,
        percent: 100,
        status: 'failed',
        message: '下游服务返回失败：请重试或上传替代文件。',
      };
    }
    return {
      taskId,
      percent: 100,
      status: 'completed',
      message: '分析已完成，已生成结果。',
    };
  }
  return {
    taskId,
    percent,
    status: 'running',
    message: 'AI 引擎正在分析文档。',
  };
}

export function ReferenceAsyncTaskExample() {
  const [phase, setPhase] = useState<TaskPhase>('idle');
  const [taskId, setTaskId] = useState<string>();
  const [percent, setPercent] = useState(0);
  const [message, setMessage] = useState('等待提交任务。');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const startedAtRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const submitRef = useRef<number | null>(null);
  const pollRef = useRef<number | null>(null);

  const currentStep = useMemo(() => {
    if (percent < 30) return 0;
    if (percent < 75) return 1;
    return 2;
  }, [percent]);

  function clearTimers() {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
    if (submitRef.current !== null) {
      window.clearInterval(submitRef.current);
      submitRef.current = null;
    }
  }

  function stopAll() {
    abortRef.current?.abort();
    abortRef.current = null;
    clearTimers();
    setSecondsLeft(0);
  }

  function markIdle() {
    setPhase('idle');
    setTaskId(undefined);
    setPercent(0);
    setMessage('等待提交任务。');
  }

  useEffect(
    () => () => {
      stopAll();
    },
    [],
  );

  useEffect(() => {
    if (phase !== 'running' && phase !== 'submitting') {
      return;
    }

    if (!pollRef.current) {
      pollRef.current = window.setInterval(() => {
        if (!taskId || phase !== 'running') {
          return;
        }
        if (abortRef.current?.signal.aborted) {
          return;
        }
        const elapsed = Date.now() - startedAtRef.current;
        const status = fakeFetchTask(taskId, startedAtRef.current, elapsed);
        setPercent(status.percent);
        setMessage(status.message);
        if (status.status === 'completed') {
          setPhase('completed');
          stopAll();
        } else if (status.status === 'failed') {
          setPhase('failed');
          stopAll();
        }
      }, 1000);
    }

    if (phase === 'running' && secondsLeft <= 0) {
      setPhase('timeout');
      stopAll();
      return;
    }

    if (!submitRef.current) {
      submitRef.current = window.setInterval(() => {
        if (phase !== 'running' && phase !== 'submitting') return;
        setSecondsLeft((left) => {
          if (left <= 0) return 0;
          return left - 1;
        });
      }, 1000);
    }

    return clearTimers;
  }, [phase, secondsLeft, taskId]);

  async function start() {
    if (phase === 'running' || phase === 'submitting') return;
    stopAll();
    setPhase('submitting');
    setPercent(0);
    setMessage('提交任务中…');
    setSecondsLeft(18);
    abortRef.current = new AbortController();

    try {
      const submitted = await fakeSubmitTask();
      if (abortRef.current?.signal.aborted) return;
      startedAtRef.current = submitted.startedAt;
      setTaskId(submitted.taskId);
      setPercent(5);
      setMessage('任务已提交，开始轮询。');
      setPhase('running');
    } catch {
      setPhase('failed');
      setMessage('任务提交失败，建议稍后重试。');
      stopAll();
    }
  }

  function cancel() {
    if (phase !== 'running' && phase !== 'submitting') return;
    stopAll();
    setPhase('cancelled');
    setMessage('任务已取消，服务端任务可继续执行，请在任务列表核对。');
  }

  return (
    <div className="reference-examples__stack">
      <Alert
        showIcon
        type="info"
        title="长时间 AI 任务样例（提交 + 轮询）"
        description="真实实现：提交后拿到 taskId，轮询 task 状态接口获取进度；不在前端关闭时强制取消服务端任务。"
      />
      <Card title="文档分析任务">
        <Space direction="vertical" size="large" className="reference-examples__full-width">
          <Steps
            current={currentStep}
            status={
              phase === 'cancelled' || phase === 'failed' || phase === 'timeout'
                ? 'error'
                : phase === 'completed'
                  ? 'finish'
                  : 'process'
            }
            items={[{ title: '提交任务' }, { title: 'AI 分析' }, { title: '导出结果' }]}
          />
          {taskId ? <Typography.Text code>taskId: {taskId}</Typography.Text> : null}
          <Progress
            percent={percent}
            status={phase === 'failed' ? 'exception' : phase === 'completed' ? 'success' : 'active'}
            showInfo
          />
          <Typography.Text>
            {phase === 'idle' && '等待提交任务。'}
            {phase === 'submitting' && '提交中，等待服务端接收…'}
            {phase === 'running' && `${message} 剩余 ${secondsLeft} 秒。`}
            {phase === 'completed' && '任务完成，可下载分析结果。'}
            {phase === 'failed' && '任务执行失败，请重试。'}
            {phase === 'cancelled' && '任务已取消。'}
            {phase === 'timeout' && '任务执行超时，请重试。'}
          </Typography.Text>
          <Space>
            <Button type="primary" disabled={phase === 'running' || phase === 'submitting'} onClick={start}>
              {phase === 'completed' ? '重新分析' : '开始分析'}
            </Button>
            <Button danger disabled={phase !== 'running' && phase !== 'submitting'} onClick={cancel}>
              取消任务
            </Button>
            <Button onClick={markIdle}>重置</Button>
          </Space>
        </Space>
      </Card>
    </div>
  );
}
