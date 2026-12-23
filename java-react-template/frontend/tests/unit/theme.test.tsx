import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ThemeProvider } from '../../src/app/providers/theme-provider';
import { applyThemeVariables } from '../../src/shared/theme/theme-utils';

describe('theme baseline', () => {
  it('applies CSS variables from runtime theme config', () => {
    applyThemeVariables({ theme: 'light', brandColor: '#2563eb' });

    expect(document.documentElement.style.getPropertyValue('--app-brand-color')).toBe('#2563eb');
    expect(document.documentElement.style.getPropertyValue('--app-color-brand')).toBe('#2563eb');
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('renders children through Ant Design theme provider', () => {
    render(
      <ThemeProvider theme={{ theme: 'dark', brandColor: '#123456' }}>
        <span>themed child</span>
      </ThemeProvider>,
    );

    expect(document.body.textContent).toContain('themed child');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
});
