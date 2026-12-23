import { ConfigProvider, theme as antdTheme } from 'antd';
import { useEffect, type ReactNode } from 'react';

import { defaultComponentToken, defaultThemeToken } from '../../shared/theme/theme-tokens';
import { applyThemeVariables, type RuntimeThemeConfig } from '../../shared/theme/theme-utils';

export function ThemeProvider({
  theme,
  children,
}: {
  theme: RuntimeThemeConfig;
  children: ReactNode;
}) {
  useEffect(() => {
    applyThemeVariables(theme);
  }, [theme]);

  return (
    <ConfigProvider
      theme={{
        algorithm: theme.theme === 'dark' ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
        components: defaultComponentToken,
        token: {
          ...defaultThemeToken,
          colorPrimary: theme.brandColor,
        },
      }}
    >
      {children}
    </ConfigProvider>
  );
}
