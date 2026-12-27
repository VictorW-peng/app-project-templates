import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { AppRuntimeProvider } from '../../src/app/providers/app-runtime-provider';
import { PlatformRuntimeProvider } from '../../src/app/providers/platform-runtime-provider';
import { AppShell } from '../../src/app/shells/AppShell';
import { EmbedShell } from '../../src/app/shells/EmbedShell';
import { createRuntimeFixture } from '../helpers/runtime-fixture';

function renderWithRuntime(element: ReactNode) {
  const runtime = createRuntimeFixture();

  return render(
    <MemoryRouter initialEntries={['/app']}>
      <AppRuntimeProvider runtime={runtime}>
        <PlatformRuntimeProvider platform={runtime.platform}>{element}</PlatformRuntimeProvider>
      </AppRuntimeProvider>
    </MemoryRouter>,
  );
}

describe('shells', () => {
  it('renders standalone chrome in AppShell', () => {
    renderWithRuntime(
      <AppShell pageTitle="Standalone">
        <p>Content</p>
      </AppShell>,
    );

    expect(screen.getByRole('banner').textContent).toContain('Standalone');
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.getByRole('button', { name: '用户菜单' })).toBeTruthy();
    expect(screen.getByText('Content')).toBeTruthy();
  });

  it('omits standalone chrome in EmbedShell', () => {
    renderWithRuntime(
      <EmbedShell>
        <p>Embedded Content</p>
      </EmbedShell>,
    );

    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.getByText('Embedded Content')).toBeTruthy();
  });
});
