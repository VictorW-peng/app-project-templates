import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  integrationAdapterKinds,
  integrationModes,
  type IntegrationAdapter,
} from '../../src/integrations/registry/integration-contract';

describe('IntegrationAdapter contract', () => {
  it('defines supported adapter kinds and modes', () => {
    expect(integrationAdapterKinds).toEqual(['native', 'iframe']);
    expect(integrationModes).toEqual(['standalone', 'embed']);
  });

  it('exposes kind, support check, and renderable page creation', () => {
    const adapter: IntegrationAdapter = {
      kind: 'native',
      supports: (mode) => mode === 'standalone',
      createPage: () => <p>Native page</p>,
    };

    expect(adapter.kind).toBe('native');
    expect(adapter.supports('standalone')).toBe(true);
    render(adapter.createPage({ mode: 'standalone' }));
    expect(screen.getByText('Native page')).toBeTruthy();
  });
});
