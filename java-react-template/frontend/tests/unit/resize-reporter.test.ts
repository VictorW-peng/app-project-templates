import { describe, expect, it, vi } from 'vitest';

import { reportReady, reportResize } from '../../src/platform/embed/resize-reporter';

describe('embed lifecycle reporting', () => {
  it('posts app:ready and app:resize messages to parent', () => {
    const parent = { postMessage: vi.fn() };

    reportReady({
      parent: parent as unknown as Window,
      targetOrigin: 'https://platform.example',
      appId: 'app-1',
    });
    reportResize({
      parent: parent as unknown as Window,
      targetOrigin: 'https://platform.example',
      height: 640,
    });

    expect(parent.postMessage).toHaveBeenCalledWith(
      { type: 'app:ready', payload: { appId: 'app-1' } },
      'https://platform.example',
    );
    expect(parent.postMessage).toHaveBeenCalledWith(
      { type: 'app:resize', payload: { height: 640 } },
      'https://platform.example',
    );
  });
});
