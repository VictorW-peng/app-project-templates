import { createContext, useContext } from 'react';
import type { ThemeMode } from '../config/runtime-config-types';
import type { DensityMode } from './theme-utils';

export interface ThemePreferencesValue {
  themeMode: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  density: DensityMode;
  brandColor: string;
  setThemeMode: (mode: ThemeMode) => void;
  setDensity: (density: DensityMode) => void;
}

const fallbackPreferences: ThemePreferencesValue = {
  themeMode: 'light',
  resolvedTheme: 'light',
  density: 'comfortable',
  brandColor: '#2563eb',
  setThemeMode: () => undefined,
  setDensity: () => undefined,
};

export const ThemePreferencesContext = createContext<ThemePreferencesValue>(fallbackPreferences);

export function useThemePreferences(): ThemePreferencesValue {
  return useContext(ThemePreferencesContext);
}
