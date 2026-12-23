import type { AppRuntime } from '../../bootstrap/create-app-runtime';
import { useOptionalAppRuntime } from '../../shared/hooks/use-app-runtime';
import { useOptionalPlatformSnapshot } from '../../app/providers/platform-runtime-provider';
import './home.css';

export function HomePage({ runtime }: { runtime?: Pick<AppRuntime, 'config'> }) {
  const contextRuntime = useOptionalAppRuntime();
  const platform = useOptionalPlatformSnapshot();
  const activeRuntime = runtime ?? contextRuntime;
  const tenantId = platform?.context.tenantId;

  if (!activeRuntime) {
    throw new Error('HomePage requires runtime props or AppRuntimeProvider');
  }

  return (
    <section className="home-page">
      <header className="home-page__heading">
        <span className="home-page__eyebrow">管理工作台</span>
        <h2>{activeRuntime.config.app.name}</h2>
        <p>通过左侧菜单进入已授权的功能，开展日常管理工作。</p>
      </header>
      <div className="home-page__context">
        <h3>当前工作环境</h3>
        <p>Runtime mode: {activeRuntime.config.platform.embedMode}</p>
        <p>Theme: {platform?.theme ?? activeRuntime.config.ui?.theme ?? 'light'}</p>
        <p>Tenant: {typeof tenantId === 'string' ? tenantId : 'none'}</p>
      </div>
    </section>
  );
}
