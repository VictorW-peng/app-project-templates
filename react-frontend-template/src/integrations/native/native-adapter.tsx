import type { ReactNode } from 'react';

import type { IntegrationAdapter } from '../registry/integration-contract';

export function createNativeAdapter(renderPage: () => ReactNode): IntegrationAdapter {
  return {
    kind: 'native',
    supports: (mode) => mode === 'standalone' || mode === 'embed',
    createPage: () => renderPage(),
  };
}
