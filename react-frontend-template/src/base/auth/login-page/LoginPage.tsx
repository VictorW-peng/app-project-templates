import { useState, type FormEvent } from 'react';
import { useAppRuntime } from '../../../shared/hooks/use-app-runtime';
import { useSession } from '../../../shared/hooks/use-session';
import { getApiErrorMessage } from '../../../shared/api/api-error';
import { AuthGuard } from '../../../shared/components/auth-guard/AuthGuard';
import { BrandMark } from '../../../shared/components/brand-mark/BrandMark';
import { PasswordField } from '../../../shared/components/password-field/PasswordField';
import { passwordIssue } from '../../../shared/auth/password';
import { Button, Input } from '../../../shared/ui';
import '../../../shared/components/management/management.css';
import './auth.css';

import type { EntryFailure } from '../browser-session';

const failures: Record<EntryFailure, [string, string]> = {
  pending: [
    '账号待管理员授权',
    '已登记您的首次访问申请。请联系应用管理员开通或关联权限后，从芯境重新打开。',
  ],
  denied: ['暂无应用访问权限', '当前芯境身份未获得准入，请联系应用管理员。'],
  disabled: ['账号已被停用', '当前账号在本应用的访问权限已停用，请联系应用管理员。'],
  error: [
    '无法完成芯境登录核验',
    '入口凭证无效、已过期或应用配置不匹配，请关闭本页并从芯境应用中心重新打开。',
  ],
};

export function LoginPage() {
  const current = useSession();
  if (current?.status === 'isolated')
    return <LoginCard key={current.result} result={current.result} />;
  return (
    <AuthGuard login>
      <LoginCard signedOut={current?.status === 'anonymous' && current.signedOut} />
    </AuthGuard>
  );
}

function LoginCard({ result, signedOut }: { result?: EntryFailure; signedOut?: boolean }) {
  const { config } = useAppRuntime();
  const xinjing = config.auth.loginMode === 'xinjing';
  return (
    <main className="login-shell">
      <section className="login-card" aria-labelledby="login-heading">
        <div className="login-brand">
          <BrandMark />
          <div>
            <h1 id="login-heading">{config.app.name}</h1>
            {!xinjing && <p>使用本地工作账号登录</p>}
          </div>
        </div>
        {xinjing ? (
          <>
            {result ? (
              <div role="status" className="entry-result">
                <h2>{failures[result][0]}</h2>
                <p>{failures[result][1]}</p>
              </div>
            ) : (
              <p role="status">
                {signedOut
                  ? '已退出本应用当前会话，不影响芯境登录状态。如需继续使用，请从芯境重新打开应用。'
                  : '请从芯境应用中心点击「' + config.app.name + '」，在新标签页打开。'}
              </p>
            )}
            {config.auth.localLoginEnabled === true && (
              <details className="local-access">
                <summary>管理员本地账号登录</summary>
                <p>仅限应用明确授权的本地账号使用。</p>
                <LoginForm />
              </details>
            )}
          </>
        ) : (
          <>
            <LoginForm />
            <p className="login-footer-note">
              账号由应用管理员统一开通，如需开通或调整权限请联系管理员。
            </p>
          </>
        )}
      </section>
    </main>
  );
}

function LoginForm() {
  const {
    auth: { session },
  } = useAppRuntime();
  const current = useSession();
  const busy =
    current?.status === 'logging-in' || (current?.status === 'isolated' && current.submitting);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!session || busy) return;
    const issue =
      !username.trim() || username.trim().length > 64
        ? '请输入 1 至 64 个字符的账号。'
        : passwordIssue(password);
    if (issue) {
      setError(issue);
      return;
    }
    setError('');
    try {
      await session.login({ username: username.trim(), password });
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    }
  }
  return (
    <form
      className="login-form"
      onSubmit={submit}
      noValidate
      aria-describedby={error ? 'login-error' : undefined}
    >
      {error && (
        <div id="login-error" className="form-error" role="alert">
          {error}
        </div>
      )}
      <div className="field">
        <label htmlFor="username">账号</label>
        <Input
          id="username"
          autoComplete="username"
          name="username"
          required
          placeholder="请输入登录账号"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
      </div>
      <PasswordField id="password" label="密码" value={password} onChange={setPassword} />
      <Button
        variant="primary"
        type="submit"
        fullWidth
        loading={busy}
        disabled={!session}
        className="login-form__submit"
      >
        {busy ? '登录中…' : '登录'}
      </Button>
    </form>
  );
}
