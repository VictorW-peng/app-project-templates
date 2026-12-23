import type { IntegrationAdapter, IntegrationAdapterKind, IntegrationMode } from './integration-contract';

export function createIntegrationRegistry() {
  const adapters = new Map<IntegrationAdapterKind, IntegrationAdapter>();

  return {
    register: (adapter: IntegrationAdapter) => {
      adapters.set(adapter.kind, adapter);
    },
    resolve: (kind: IntegrationAdapterKind) => {
      if (!adapters.has(kind)) {
        throw new Error(`Unknown integration adapter: ${kind}`);
      }

      return adapters.get(kind)!;
    },
    supports: (kind: IntegrationAdapterKind, mode: IntegrationMode) => {
      const adapter = adapters.get(kind);
      return adapter ? adapter.supports(mode) : false;
    },
    has: (kind: IntegrationAdapterKind) => adapters.has(kind),
    list: () => Array.from(adapters.values()),
  };
}

export type IntegrationRegistry = ReturnType<typeof createIntegrationRegistry>;
