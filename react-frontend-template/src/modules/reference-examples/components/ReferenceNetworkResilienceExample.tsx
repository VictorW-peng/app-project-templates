import { Alert, Button, Card, Descriptions, Form, Input, Radio, Space, Table, Tag, Typography } from 'antd';
import { useMemo, useRef, useState } from 'react';

import { ApiError, getApiErrorMessage, normalizeApiError } from '../../../shared/api/api-error';

type SampleScenario = 'success' | 'validation' | 'network' | 'conflict' | 'timeout';

interface QueryParams {
  keyword: string;
  scenario: SampleScenario;
}

interface AppRow {
  key: string;
  module: string;
  owner: string;
}

interface MockResponse {
  requestId: string;
  rows: AppRow[];
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function createRequestId(): string {
  return `req-${Date.now()}-${Math.floor(Math.random() * 9999)}`;
}

async function mockSearchApi(params: QueryParams, signal: AbortSignal): Promise<MockResponse> {
  const requestId = createRequestId();
  const delay = 700 + Math.floor(Math.random() * 900);

  const failMap: Record<SampleScenario, () => void> = {
    success: () => undefined,
    validation: () => {
      throw new ApiError({
        code: 'validation_error',
        status: 422,
        userMessage: '输入校验未通过',
        details: { fields: ['keyword'], reason: '请先填写关键字' },
      });
    },
    network: () => {
      throw new TypeError('ECONNRESET');
    },
    conflict: () => {
      throw new ApiError({
        code: 'resource_version_conflict',
        status: 409,
        userMessage: '并发版本冲突',
        details: { code: 409 },
      });
    },
    timeout: () => undefined,
  };

  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      if (signal.aborted) {
        reject(new DOMException('Request was aborted', 'AbortError'));
        return;
      }
      try {
        failMap[params.scenario]();
      } catch (error) {
        reject(error);
        return;
      }
      if (params.scenario === 'timeout') {
        reject(new DOMException('Request timeout', 'TimeoutError'));
        return;
      }

      const keyword = params.keyword.trim().toLocaleLowerCase();
      const rows: AppRow[] = [
        { key: 'svc-1', module: '业务巡检', owner: '刘洋' },
        { key: 'svc-2', module: '知识库问答', owner: '赵雷' },
        { key: 'svc-3', module: '风控预警', owner: '杨明' },
      ].filter((row) => !keyword || row.module.toLocaleLowerCase().includes(keyword));
      resolve({ requestId, rows });
    }, delay);

    signal.addEventListener(
      'abort',
      () => {
        window.clearTimeout(timer);
        reject(new DOMException('Request was aborted', 'AbortError'));
      },
      { once: true },
    );
  });
}

export function ReferenceNetworkResilienceExample() {
  const [form] = Form.useForm<QueryParams>();
  const [scenario, setScenario] = useState<SampleScenario>('success');
  const [keyword, setKeyword] = useState('风控');
  const [rows, setRows] = useState<AppRow[]>([]);
  const [requestId, setRequestId] = useState<string>();
  const [errorMessage, setErrorMessage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [responseFrom, setResponseFrom] = useState<string>();
  const controllerRef = useRef<AbortController | null>(null);
  const requestSeq = useRef(0);

  const businessErrorMessage = useMemo(() => {
    if (!errorMessage) return '';
    return errorMessage;
  }, [errorMessage]);

  async function search() {
    if (busy) {
      return;
    }
    const currentSeq = ++requestSeq.current;
    const controller = new AbortController();
    controllerRef.current = controller;

    const values: QueryParams = {
      keyword,
      scenario,
    };
    setBusy(true);
    setErrorMessage(undefined);
    setResponseFrom('等待返回…');

    try {
      const data = await mockSearchApi(values, controller.signal);
      if (currentSeq !== requestSeq.current) return;
      setRows(data.rows);
      setRequestId(data.requestId);
      setResponseFrom(`请求成功（requestId=${data.requestId}）`);
    } catch (error) {
      if (currentSeq !== requestSeq.current) return;
      if (isAbortError(error)) {
        setResponseFrom('请求已取消');
        return;
      }
      const normalized = normalizeApiError(error);
      const finalMessage = getApiErrorMessage(normalized, {
        resource_version_conflict: '该条记录已被其他人变更，请先刷新再操作。',
        validation_error: '请先完善关键字后再查询，当前请求被拒绝。',
      });
      setErrorMessage(finalMessage);
      setResponseFrom('请求失败');
      setRows([]);
    } finally {
      if (currentSeq === requestSeq.current) {
        setBusy(false);
      }
    }
  }

  function cancel() {
    controllerRef.current?.abort();
  }

  function retry() {
    search();
  }

  return (
    <div className="reference-examples__stack">
      <Alert
        showIcon
        type="warning"
        title="网络与并发错误处理样例"
        description="用于演示保存入参、请求取消、重试和请求级错误文案映射；真实接入时将 mockSearchApi 替换为 runtime.apiClient 对应接口。"
      />
      <Card>
        <Space direction="vertical" size="middle" className="reference-examples__full-width">
          <Form form={form} layout="vertical">
            <Form.Item label="关键词" required>
              <Input
                value={keyword}
                placeholder="输入查询词"
                allowClear
                onChange={(event) => setKeyword(event.target.value)}
              />
            </Form.Item>
            <Form.Item label="模拟场景" required>
              <Radio.Group
                value={scenario}
                options={[
                  { label: '正常返回', value: 'success' },
                  { label: '参数校验失败', value: 'validation' },
                  { label: '网络错误', value: 'network' },
                  { label: '并发版本冲突', value: 'conflict' },
                  { label: '超时', value: 'timeout' },
                ]}
                onChange={(event) => setScenario(event.target.value)}
              />
            </Form.Item>
          </Form>
          <Space>
            <Button type="primary" loading={busy} onClick={search}>
              提交查询
            </Button>
            <Button disabled={!busy} onClick={cancel}>
              取消请求
            </Button>
            <Button onClick={retry}>重试</Button>
          </Space>
          <Descriptions size="small" column={1}>
            <Descriptions.Item label="保留表单输入">
              提交失败后输入框与场景不会被清空，便于用户直接再次编辑重试。
            </Descriptions.Item>
            <Descriptions.Item label="最近响应">
              <Tag color={busy ? 'processing' : errorMessage ? 'error' : 'success'}>
                {responseFrom ?? '尚未请求'}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="Request ID">
              <Typography.Text code>{requestId ?? '无'}</Typography.Text>
            </Descriptions.Item>
          </Descriptions>
          {errorMessage ? <Alert showIcon type="error" title={errorMessage} /> : null}
          <Table
            rowKey="key"
            size="small"
            pagination={false}
            dataSource={rows}
            columns={[
              { title: '模块', dataIndex: 'module' },
              { title: '负责人', dataIndex: 'owner' },
            ]}
            locale={{ emptyText: businessErrorMessage ? '请求失败' : '暂无结果' }}
          />
          <Typography.Text type="secondary">
            {errorMessage ? `错误文案来源：${businessErrorMessage}` : '接口异常时请只展示 getApiErrorMessage。'}
          </Typography.Text>
        </Space>
      </Card>
    </div>
  );
}

