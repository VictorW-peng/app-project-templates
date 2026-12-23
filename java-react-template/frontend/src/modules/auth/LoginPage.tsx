import { LockOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Form, Input } from 'antd';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

import { useAppRuntime } from '../../shared/hooks/use-app-runtime';
import { getApiErrorMessage } from '../../shared/api/api-error';
import { createAuthApi } from './auth-api';
import './auth.css';

type LoginFields = {
  username: string;
  password: string;
  code?: string;
};

export function LoginPage() {
  const runtime = useAppRuntime();
  const navigate = useNavigate();
  const location = useLocation();
  const api = createAuthApi(runtime.apiClient);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>();
  const [captcha, setCaptcha] = useState<{ enabled: boolean; image?: string; uuid?: string }>({ enabled: false });

  const refreshCaptcha = async () => {
    try {
      setCaptcha(await api.captcha());
    } catch {
      setCaptcha({ enabled: false });
    }
  };

  useEffect(() => {
    void refreshCaptcha();
  }, []);

  const submit = async (values: LoginFields) => {
    setSubmitting(true);
    setError(undefined);

    try {
      const token = await api.login({ ...values, uuid: captcha.uuid });
      runtime.auth.setToken(token);
      const [user, routers] = await Promise.all([api.currentUser(), api.routers()]);
      runtime.platform.setContext({
        userName: user.displayName,
        username: user.username,
        roles: user.roles,
        permissions: user.permissions,
        routers,
      });
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from?.startsWith('/') ? from : '/app', { replace: true });
    } catch (submitError) {
      setError(getApiErrorMessage(submitError, { unauthenticated: '用户名或密码不正确。' }));
      await refreshCaptcha();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-page">
      <div className="auth-page__layout">
        <section className="auth-page__form-panel" aria-label="登录表单">
          <Card className="auth-page__card" variant="borderless">
            <div className="auth-page__identity" aria-hidden="true">
              <span className="auth-page__mark">P</span>
              <span>
                <strong>{runtime.config.app.name}</strong>
                <small>后台管理工作台</small>
              </span>
            </div>
            <div className="auth-page__card-heading">
              <h1>欢迎登录</h1>
              <p>使用你的工作账号进入管理平台</p>
            </div>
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
              {captcha.enabled ? (
                <div className="auth-page__captcha-row">
                  <Form.Item
                    label="验证码"
                    name="code"
                    rules={[{ required: true, message: '请输入验证码' }]}
                  >
                    <Input autoComplete="off" maxLength={8} placeholder="请输入验证码" size="large" />
                  </Form.Item>
                  <button
                    className="auth-page__captcha-image"
                    type="button"
                    aria-label="刷新验证码"
                    onClick={() => void refreshCaptcha()}
                  >
                    {captcha.image ? <img alt="验证码" src={`data:image/png;base64,${captcha.image}`} /> : '刷新'}
                  </button>
                </div>
              ) : null}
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
        </section>
      </div>
    </main>
  );
}
