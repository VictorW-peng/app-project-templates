import type { IntegrationRegistry } from '../../integrations/registry/integration-registry';
import { useOptionalAppRuntime } from '../../shared/hooks/use-app-runtime';
import type { IntegrationAdapterKind } from '../../integrations/registry/integration-contract';
import { PageHeader } from '../../shared/components/page-header/PageHeader';
import './integration-demo.css';

const adapterTitles: Record<IntegrationAdapterKind, string> = {
  native: 'Native',
  iframe: 'Iframe',
};

export function IntegrationDemoPage({ registry }: { registry?: IntegrationRegistry }) {
  const runtime = useOptionalAppRuntime();
  const activeRegistry = registry ?? runtime?.integrationRegistry;
  const integrationConfig = runtime?.config.integration;

  if (!activeRegistry) {
    throw new Error('IntegrationDemoPage requires registry props or AppRuntimeProvider');
  }

  return (
    <section className="integration-demo">
      <PageHeader title="Integration adapters" description="集成适配器参考，仅展示现有接入能力。" />
      {activeRegistry.list().map((adapter) => (
        <article className="integration-demo__adapter" key={adapter.kind} aria-label={`${adapter.kind} adapter`}>
          <h3>{adapter.kind}</h3>
          {adapter.createPage({
            mode: 'embed',
            title: adapterTitles[adapter.kind],
            url: adapter.kind === 'iframe' ? integrationConfig?.iframeUrl : undefined,
          })}
        </article>
      ))}
    </section>
  );
}
