import { describe, expect, it } from 'vitest';

import { parseEmbedContext } from '../../src/platform/embed/embed-context';

describe('parseEmbedContext', () => {
  it('parses non-sensitive embed query context', () => {
    const context = parseEmbedContext(
      'https://host.example/embed?platformAppId=app-1&tenantId=t-1&locale=zh-CN&theme=dark&context=%7B%22source%22%3A%22market%22%7D',
    );

    expect(context).toEqual({
      platformAppId: 'app-1',
      tenantId: 't-1',
      locale: 'zh-CN',
      theme: 'dark',
      context: { source: 'market' },
    });
  });

  it('ignores token-like query parameters', () => {
    const context = parseEmbedContext(
      'https://host.example/embed?token=secret&access_token=secret&authToken=secret&tenantId=t-1',
    );

    expect(context).toEqual({ tenantId: 't-1' });
    expect(JSON.stringify(context)).not.toContain('secret');
  });
});
