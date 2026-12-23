import type { ThemeMode } from '../config/runtime-config-types';

export type RuntimeThemeConfig = {
  theme: ThemeMode;
  brandColor: string;
};

export function applyThemeVariables(theme: RuntimeThemeConfig): void {
  document.documentElement.dataset.theme = theme.theme;
  document.documentElement.style.setProperty('--app-brand-color', theme.brandColor);
  document.documentElement.style.setProperty('--app-color-brand', theme.brandColor);
}
