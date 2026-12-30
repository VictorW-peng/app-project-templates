import type { IntegrationAdapterKind } from '../../integrations/registry/integration-contract';
import type { IntegrationRegistry } from '../../integrations/registry/integration-registry';
import { PageHeader } from '../../shared/blocks';
import { useOptionalAppRuntime } from '../../shared/hooks/use-app-runtime';
import { Card } from '../../shared/ui';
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
      <PageHeader
        title="宿主嵌入与适配器演示"
        description="验证 native 与 iframe 两种集成适配器在受控边界下的渲染行为（仅开发构建注册）。"
      />
      <div className="integration-demo__list">
        {activeRegistry.list().map((adapter) => (
          <article
            key={adapter.kind}
            className="integration-demo__adapter"
            aria-label={`${adapter.kind} adapter`}
          >
            <Card>
              <h3 className="integration-demo__adapter-title">{adapter.kind}</h3>
              {adapter.createPage({
                mode: 'embed',
                title: adapterTitles[adapter.kind],
                url: adapter.kind === 'iframe' ? integrationConfig?.iframeUrl : undefined,
              })}
            </Card>
          </article>
        ))}
      </div>
    </section>
  );
}
