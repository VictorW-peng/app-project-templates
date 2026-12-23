import { ErrorState } from '../../shared/components/error-state/ErrorState';
import { IframeContainer } from '../../shared/components/iframe-container/IframeContainer';
import type { IntegrationAdapter } from '../registry/integration-contract';

export function createIframeAdapter(): IntegrationAdapter {
  return {
    kind: 'iframe',
    supports: (mode) => mode === 'standalone' || mode === 'embed',
    createPage: ({ url, title }) => {
      if (!url) {
        return <ErrorState title="Configuration error" message="Iframe URL is required." />;
      }

      return <IframeContainer title={title ?? 'External application'} src={url} />;
    },
  };
}
