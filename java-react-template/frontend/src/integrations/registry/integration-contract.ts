import type { ReactNode } from 'react';

export const integrationAdapterKinds = ['native', 'iframe'] as const;
export const integrationModes = ['standalone', 'embed'] as const;

export type IntegrationAdapterKind = (typeof integrationAdapterKinds)[number];
export type IntegrationMode = (typeof integrationModes)[number];

export type IntegrationPageConfig = {
  mode: IntegrationMode;
  url?: string;
  title?: string;
};

export interface IntegrationAdapter {
  kind: IntegrationAdapterKind;
  supports(mode: IntegrationMode): boolean;
  createPage(config: IntegrationPageConfig): ReactNode;
}
