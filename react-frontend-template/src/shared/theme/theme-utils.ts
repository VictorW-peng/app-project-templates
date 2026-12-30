import type { ThemeMode } from '../config/runtime-config-types';

export type DensityMode = 'comfortable' | 'compact';

export type RuntimeThemeConfig = {
  theme: ThemeMode;
  brandColor: string;
  density?: DensityMode;
};

const THEME_STORAGE_KEY = 'app.ui.theme';
const DENSITY_STORAGE_KEY = 'app.ui.density';
const DEFAULT_LIGHT_BRAND = '#2563eb';
const DEFAULT_DARK_BRAND = '#3b82f6';
const DARK_SURFACE_HEX = '#121927';
const DARK_FALLBACK_BRAND = '#60a5fa';
const MIN_AA_CONTRAST = 4.5;

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'auto';
}

export function isDensityMode(value: unknown): value is DensityMode {
  return value === 'comfortable' || value === 'compact';
}

export function normalizeBrandColor(color: string): string {
  const trimmed = color.trim().toLowerCase();
  const shortHex = /^#([0-9a-f]{3})$/.exec(trimmed);
  if (shortHex) {
    const [r, g, b] = shortHex[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return trimmed;
}

export function isDefaultBrandColor(color: string): boolean {
  return normalizeBrandColor(color) === DEFAULT_LIGHT_BRAND;
}

function parseHexRgb(hex: string): [number, number, number] | null {
  const normalized = normalizeBrandColor(hex);
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/.exec(normalized);
  if (!match) return null;
  return [
    Number.parseInt(match[1], 16),
    Number.parseInt(match[2], 16),
    Number.parseInt(match[3], 16),
  ];
}

function toHexRgb(r: number, g: number, b: number): string {
  const clamp = (channel: number) =>
    Math.max(0, Math.min(255, Math.round(channel)))
      .toString(16)
      .padStart(2, '0');
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
}

function relativeLuminance(rgb: [number, number, number]): number {
  const linear = rgb.map((value) => {
    const srgb = value / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

export function contrastRatio(hexA: string, hexB: string): number {
  const rgbA = parseHexRgb(hexA);
  const rgbB = parseHexRgb(hexB);
  if (!rgbA || !rgbB) return 1;
  const lumA = relativeLuminance(rgbA);
  const lumB = relativeLuminance(rgbB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * 归一化品牌色，并在暗色模式下确保前景色对深色卡片表面（#121927）满足 WCAG AA（>= 4.5:1）。
 */
export function resolveAccessibleBrandColor(brandColor: string, isDark: boolean): string {
  const normalized = normalizeBrandColor(brandColor);
  if (!isDark) {
    return normalized || DEFAULT_LIGHT_BRAND;
  }
  if (!normalized || normalized === DEFAULT_LIGHT_BRAND) {
    return DEFAULT_DARK_BRAND;
  }
  const rgb = parseHexRgb(normalized);
  if (!rgb) {
    return DARK_FALLBACK_BRAND;
  }
  if (contrastRatio(normalized, DARK_SURFACE_HEX) >= MIN_AA_CONTRAST) {
    return normalized;
  }
  for (let step = 1; step <= 20; step += 1) {
    const ratio = step / 20;
    const candidate = toHexRgb(
      rgb[0] + (255 - rgb[0]) * ratio,
      rgb[1] + (255 - rgb[1]) * ratio,
      rgb[2] + (255 - rgb[2]) * ratio,
    );
    if (contrastRatio(candidate, DARK_SURFACE_HEX) >= MIN_AA_CONTRAST) {
      return candidate;
    }
  }
  return DARK_FALLBACK_BRAND;
}

export function readStoredThemeMode(): ThemeMode | undefined {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeMode(stored) ? stored : undefined;
  } catch {
    return undefined;
  }
}

export function writeStoredThemeMode(mode: ThemeMode): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // 忽略无存储权限或隐私模式下的写入限制。
  }
}

export function readStoredDensityMode(): DensityMode | undefined {
  try {
    const stored = window.localStorage.getItem(DENSITY_STORAGE_KEY);
    return isDensityMode(stored) ? stored : undefined;
  } catch {
    return undefined;
  }
}

export function writeStoredDensityMode(density: DensityMode): void {
  try {
    window.localStorage.setItem(DENSITY_STORAGE_KEY, density);
  } catch {
    // 忽略无存储权限或隐私模式下的写入限制。
  }
}

export function resolveSystemDark(): boolean {
  try {
    return Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  } catch {
    return false;
  }
}

export function applyThemeVariables(
  theme: RuntimeThemeConfig,
  options?: { resolvedDark?: boolean },
): void {
  const root = document.documentElement;
  const isDark =
    options?.resolvedDark ??
    (theme.theme === 'dark' || (theme.theme === 'auto' && resolveSystemDark()));
  const effectiveBrand = resolveAccessibleBrandColor(theme.brandColor, isDark);

  root.dataset.theme = theme.theme;
  root.dataset.density = theme.density ?? 'comfortable';
  root.style.setProperty('--app-brand-color', effectiveBrand);
  root.style.setProperty('--app-color-brand', effectiveBrand);

  if (isDark && !isDefaultBrandColor(theme.brandColor)) {
    root.style.setProperty('--app-color-link-text', effectiveBrand);
  } else {
    root.style.removeProperty('--app-color-link-text');
  }
}
