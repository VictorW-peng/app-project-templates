import { LockOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Form, Input, Space, Typography } from 'antd';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

import type { LoginResponse } from '../../generated/api/types.gen';
import { useAppRuntime } from '../../shared/hooks/use-app-runtime';
import { getApiErrorMessage } from '../../shared/api/api-error';
import './auth.css';

type LoginFields = {
  username: string;
  password: string;
};

export function LoginPage() {
  const runtime = useAppRuntime();
  const navigate = useNavigate();
  const location = useLocation();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>();

  const submit = async (values: LoginFields) => {
    setSubmitting(true);
    setError(undefined);

    try {
      const response = await runtime.apiClient.post<LoginResponse>('/auth/login', values);
      runtime.auth.setToken(response.access_token);
      runtime.platform.setContext({
        userName: response.user.display_name,
        username: response.user.username,
        permissions: response.user.permissions,
      });
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from?.startsWith('/') ? from : '/app', { replace: true });
    } catch (submitError) {
      setError(getApiErrorMessage(submitError, { unauthenticated: '用户名或密码不正确。' }));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-page">
      <div className="auth-page__panel">
        <div className="auth-page__identity" aria-hidden="true">
          <span className="auth-page__mark">A</span>
          <span>
            <strong>{runtime.config.app.name}</strong>
            <small>企业管理工作台</small>
          </span>
        </div>
        <Card className="auth-page__card" variant="borderless">
          <Space orientation="vertical" size={4}>
            <Typography.Title level={1}>欢迎登录</Typography.Title>
            <Typography.Text type="secondary">使用你的工作账号进入管理平台</Typography.Text>
          </Space>
          <Form<LoginFields>
            className="auth-page__form"
            layout="vertical"
            requiredMark={false}
            onFinish={submit}
          >
            {error ? <Alert type="error" showIcon title={error} /> : null}
            <Form.Item
              label="账号"
              name="username"
              rules={[{ required: true, message: '请输入账号' }]}
            >
              <Input autoComplete="username" placeholder="请输入账号" size="large" />
            </Form.Item>
            <Form.Item
              label="密码"
              name="password"
              rules={[{ required: true, message: '请输入密码' }]}
            >
              <Input.Password
                autoComplete="current-password"
                placeholder="请输入密码"
                prefix={<LockOutlined />}
                size="large"
              />
            </Form.Item>
            <Button
              block
              htmlType="submit"
              loading={submitting}
              size="large"
              type="primary"
            >
              登录
            </Button>
          </Form>
          <div className="auth-page__security-note">
            <SafetyCertificateOutlined />
            <span>账号权限由系统管理员统一配置</span>
          </div>
        </Card>
        <Typography.Text className="auth-page__footer" type="secondary">
          {runtime.config.app.name} · 安全管理平台
        </Typography.Text>
      </div>
    </main>
  );
}
