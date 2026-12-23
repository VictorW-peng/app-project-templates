export type EmbedContext = {
  platformAppId?: string;
  tenantId?: string;
  locale?: string;
  theme?: 'light' | 'dark' | 'auto';
  context?: Record<string, unknown>;
};

export function parseEmbedContext(input: string): EmbedContext {
  const url = new URL(input, window.location.origin);
  const context: EmbedContext = {};

  copyStringParam(url, context, 'platformAppId');
  copyStringParam(url, context, 'tenantId');
  copyStringParam(url, context, 'locale');

  const theme = url.searchParams.get('theme');
  if (theme === 'light' || theme === 'dark' || theme === 'auto') {
    context.theme = theme;
  }

  const rawContext = url.searchParams.get('context');
  if (rawContext) {
    try {
      const parsed = JSON.parse(rawContext);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        context.context = parsed as Record<string, unknown>;
      }
    } catch {
      // Invalid context is ignored because query params are optional hints.
    }
  }

  return context;
}

function copyStringParam<K extends 'platformAppId' | 'tenantId' | 'locale'>(
  url: URL,
  context: EmbedContext,
  key: K,
): void {
  const value = url.searchParams.get(key);
  if (value) {
    context[key] = value;
  }
}
