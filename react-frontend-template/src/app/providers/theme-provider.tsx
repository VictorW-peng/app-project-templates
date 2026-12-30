import { ConfigProvider, theme as antdTheme } from 'antd';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { ThemeMode } from '../../shared/config/runtime-config-types';
import { ThemePreferencesContext } from '../../shared/theme/theme-preferences';
import { createAntdComponentToken, createAntdThemeToken } from '../../shared/theme/theme-tokens';
import {
  applyThemeVariables,
  readStoredDensityMode,
  readStoredThemeMode,
  resolveAccessibleBrandColor,
  resolveSystemDark,
  writeStoredDensityMode,
  writeStoredThemeMode,
  type DensityMode,
  type RuntimeThemeConfig,
} from '../../shared/theme/theme-utils';

export function ThemeProvider({
  theme,
  embedMode = 'standalone',
  children,
}: {
  theme: RuntimeThemeConfig;
  embedMode?: 'standalone' | 'iframe';
  children: ReactNode;
}) {
  const isIframe = embedMode === 'iframe';

  const [storedThemeMode, setStoredThemeMode] = useState<ThemeMode | undefined>(() =>
    isIframe ? undefined : readStoredThemeMode(),
  );
  const [storedDensity, setStoredDensity] = useState<DensityMode | undefined>(() =>
    isIframe ? undefined : readStoredDensityMode(),
  );
  const [systemDark, setSystemDark] = useState<boolean>(() => resolveSystemDark());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => setSystemDark(media.matches);
    handleChange();
    media.addEventListener?.('change', handleChange);
    return () => media.removeEventListener?.('change', handleChange);
  }, []);

  const setThemeMode = useCallback(
    (next: ThemeMode) => {
      if (isIframe) return;
      setStoredThemeMode(next);
      writeStoredThemeMode(next);
    },
    [isIframe],
  );

  const setDensity = useCallback(
    (next: DensityMode) => {
      if (isIframe) return;
      setStoredDensity(next);
      writeStoredDensityMode(next);
    },
    [isIframe],
  );

  const themeMode: ThemeMode = isIframe ? theme.theme : (storedThemeMode ?? theme.theme);
  const density: DensityMode = isIframe
    ? (theme.density ?? 'comfortable')
    : (storedDensity ?? theme.density ?? 'comfortable');

  const resolvedTheme: 'light' | 'dark' =
    themeMode === 'dark' || (themeMode === 'auto' && systemDark) ? 'dark' : 'light';
  const isDark = resolvedTheme === 'dark';
  const effectiveBrandColor = resolveAccessibleBrandColor(theme.brandColor, isDark);

  useEffect(() => {
    applyThemeVariables(
      {
        theme: themeMode,
        brandColor: theme.brandColor,
        density,
      },
      { resolvedDark: isDark },
    );
  }, [themeMode, theme.brandColor, density, isDark]);

  // 显式通过 token / component token 精准控制 36px/31px 双密度，避免 compactAlgorithm 对 controlHeight 二次扣减 4px。
  const algorithm = isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm;

  const antdToken = useMemo(
    () =>
      createAntdThemeToken({
        isDark,
        density,
        brandColor: theme.brandColor,
      }),
    [isDark, density, theme.brandColor],
  );

  const antdComponents = useMemo(() => createAntdComponentToken(density), [density]);

  const preferences = useMemo(
    () => ({
      themeMode,
      resolvedTheme,
      density,
      brandColor: effectiveBrandColor,
      setThemeMode,
      setDensity,
    }),
    [themeMode, resolvedTheme, density, effectiveBrandColor, setThemeMode, setDensity],
  );

  return (
    <ThemePreferencesContext.Provider value={preferences}>
      <ConfigProvider
        theme={{
          algorithm,
          components: antdComponents,
          token: antdToken,
        }}
      >
        {children}
      </ConfigProvider>
    </ThemePreferencesContext.Provider>
  );
}
