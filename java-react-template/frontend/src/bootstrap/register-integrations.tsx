import { createIframeAdapter } from '../integrations/iframe/iframe-adapter';
import { createNativeAdapter } from '../integrations/native/native-adapter';
import { createIntegrationRegistry } from '../integrations/registry/integration-registry';
import type { IntegrationAdapterKind } from '../integrations/registry/integration-contract';

export function registerIntegrations(config: {
  defaultAdapter: IntegrationAdapterKind;
  iframeUrl?: string;
}) {
  const registry = createIntegrationRegistry();

  registry.register(createNativeAdapter(() => <p>Starter application ready</p>));
  registry.register(createIframeAdapter());

  return {
    registry,
    defaultAdapter: registry.resolve(config.defaultAdapter),
  };
}
