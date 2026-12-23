import type { AppRuntime } from '../../bootstrap/create-app-runtime';
import { useOptionalAppRuntime } from '../../shared/hooks/use-app-runtime';
import { useOptionalPlatformSnapshot } from '../../app/providers/platform-runtime-provider';

export function HomePage({ runtime }: { runtime?: Pick<AppRuntime, 'config'> }) {
  const contextRuntime = useOptionalAppRuntime();
  const platform = useOptionalPlatformSnapshot();
  const activeRuntime = runtime ?? contextRuntime;
  const tenantId = platform?.context.tenantId;

  if (!activeRuntime) {
    throw new Error('HomePage requires runtime props or AppRuntimeProvider');
  }

  return (
    <section>
      <h2>{activeRuntime.config.app.name}</h2>
      <p>Runtime mode: {activeRuntime.config.platform.embedMode}</p>
      <p>Theme: {platform?.theme ?? activeRuntime.config.ui?.theme ?? 'light'}</p>
      <p>Tenant: {typeof tenantId === 'string' ? tenantId : 'none'}</p>
    </section>
  );
}
