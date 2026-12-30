import { resolveAccessibleBrandColor, type DensityMode } from './theme-utils';

const baseFontFamily =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", Arial, sans-serif';

export const defaultThemeToken = {
  fontFamily: baseFontFamily,
  colorPrimary: '#2563eb',
  colorBgBase: '#ffffff',
  colorBgContainer: '#ffffff',
  colorBgElevated: '#ffffff',
  colorBgLayout: '#f6f8fb',
  colorBgMask: 'rgba(15, 23, 42, 0.36)',
  colorText: '#1e293b',
  colorTextSecondary: '#526074',
  colorTextPlaceholder: '#64748b',
  colorTextDisabled: '#94a3b8',
  colorBorder: '#e2e8f0',
  colorSplit: '#edf2f7',
  colorPrimaryBg: '#eff6ff',
  colorPrimaryBgHover: '#dbeafe',
  colorPrimaryBorder: 'rgba(37, 99, 235, 0.28)',
  colorPrimaryActive: '#1e40af',
  colorLink: '#2563eb',
  controlHeight: 36,
  controlHeightSM: 30,
  controlHeightLG: 40,
  borderRadius: 8,
  borderRadiusSM: 6,
  borderRadiusLG: 12,
  colorSuccess: '#059669',
  colorWarning: '#d97706',
  colorError: '#dc2626',
};

export const darkThemeToken = {
  fontFamily: baseFontFamily,
  colorPrimary: '#3b82f6',
  colorBgBase: '#0b101b',
  colorBgContainer: '#121927',
  colorBgElevated: '#161f30',
  colorBgLayout: '#0b101b',
  colorBgMask: 'rgba(2, 6, 23, 0.65)',
  colorText: '#e2e8f0',
  colorTextSecondary: '#94a3b8',
  colorTextPlaceholder: '#7c8ca3',
  colorTextDisabled: '#64748b',
  colorBorder: 'rgba(148, 163, 184, 0.16)',
  colorSplit: 'rgba(148, 163, 184, 0.12)',
  colorPrimaryBg: 'rgba(59, 130, 246, 0.14)',
  colorPrimaryBgHover: 'rgba(59, 130, 246, 0.22)',
  colorPrimaryBorder: 'rgba(96, 165, 250, 0.32)',
  colorPrimaryActive: '#2563eb',
  colorLink: '#60a5fa',
  controlHeight: 36,
  controlHeightSM: 30,
  controlHeightLG: 40,
  borderRadius: 8,
  borderRadiusSM: 6,
  borderRadiusLG: 12,
  colorSuccess: '#10b981',
  colorWarning: '#f59e0b',
  colorError: '#ef4444',
};

export function createAntdThemeToken(options: {
  isDark: boolean;
  density: DensityMode;
  brandColor?: string;
}) {
  const palette = options.isDark ? darkThemeToken : defaultThemeToken;
  const compact = options.density === 'compact';
  const colorPrimary = resolveAccessibleBrandColor(
    options.brandColor ?? defaultThemeToken.colorPrimary,
    options.isDark,
  );

  return {
    ...palette,
    colorPrimary,
    colorLink: options.isDark ? colorPrimary : colorPrimary,
    controlHeight: compact ? 31 : 36,
    controlHeightSM: compact ? 26 : 30,
    controlHeightLG: compact ? 36 : 40,
    paddingContentVertical: compact ? 8 : 12,
    paddingContentHorizontal: compact ? 12 : 16,
  };
}

export function createAntdComponentToken(density: DensityMode) {
  const compact = density === 'compact';
  const controlHeight = compact ? 31 : 36;
  const controlHeightSM = compact ? 26 : 30;
  const controlHeightLG = compact ? 36 : 40;

  return {
    Card: {
      borderRadiusLG: 12,
      bodyPadding: compact ? 14 : 20,
      headerPadding: compact ? 12 : 16,
    },
    Table: {
      borderRadius: 8,
      headerBorderRadius: 8,
      fontSize: 14,
      cellPaddingBlock: compact ? 8 : 12,
      cellPaddingInline: compact ? 12 : 16,
    },
    Input: {
      borderRadius: 8,
      controlHeight,
      controlHeightSM,
      controlHeightLG,
    },
    InputNumber: {
      borderRadius: 8,
      controlHeight,
      controlHeightSM,
      controlHeightLG,
    },
    Select: {
      borderRadius: 8,
      borderRadiusLG: 8,
      controlHeight,
      controlHeightSM,
      controlHeightLG,
      optionHeight: compact ? 28 : 34,
    },
    DatePicker: {
      borderRadius: 8,
      controlHeight,
      controlHeightSM,
      controlHeightLG,
    },
    Dropdown: {
      borderRadiusLG: 10,
      controlItemBgHover: undefined,
    },
    Modal: { borderRadiusLG: 16 },
    Button: {
      borderRadius: 8,
      borderRadiusSM: 6,
      fontWeight: 500,
      controlHeight,
      controlHeightSM,
      controlHeightLG,
    },
  };
}

export const defaultComponentToken = createAntdComponentToken('comfortable');
