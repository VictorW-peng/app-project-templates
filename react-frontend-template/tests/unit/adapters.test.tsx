import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { createIframeAdapter } from '../../src/integrations/iframe/iframe-adapter';
import { createNativeAdapter } from '../../src/integrations/native/native-adapter';

describe('integration adapters', () => {
  it('native adapter renders scaffold-owned pages', () => {
    const adapter = createNativeAdapter(() => <p>Native module</p>);

    render(adapter.createPage({ mode: 'standalone' }));

    expect(adapter.kind).toBe('native');
    expect(adapter.supports('standalone')).toBe(true);
    expect(screen.getByText('Native module')).toBeTruthy();
  });

  it('iframe adapter renders configured URLs and errors on missing URL', () => {
    const adapter = createIframeAdapter();

    render(adapter.createPage({ mode: 'embed', url: 'https://example.com/embed', title: 'External' }));

    expect(screen.getByTitle('External')).toHaveProperty('src', 'https://example.com/embed');

    render(adapter.createPage({ mode: 'embed' }));
    expect(screen.getByText(/iframe url is required/i)).toBeTruthy();
  });
});
