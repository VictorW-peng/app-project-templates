import type { RuntimeConfig } from './runtime-config-schema';

export type AppEnvironment = RuntimeConfig['app']['env'];
export type EmbedMode = RuntimeConfig['platform']['embedMode'];
export type IntegrationAdapterKind = RuntimeConfig['integration']['defaultAdapter'];
export type ThemeMode = RuntimeConfig['ui']['theme'];
