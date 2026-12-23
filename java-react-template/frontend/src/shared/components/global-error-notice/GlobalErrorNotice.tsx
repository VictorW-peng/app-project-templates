import { useSyncExternalStore } from 'react';

import type { ErrorCoordinator } from '../../../platform/errors/error-coordinator';

const actionLabels = {
  reauthenticate: '请重新登录',
  forbidden: '权限不足',
  refresh: '请刷新数据',
  retry: '可以稍后重试',
  notify: '请稍后重试',
} as const;

export function GlobalErrorNotice({ coordinator }: { coordinator: ErrorCoordinator }) {
  const action = useSyncExternalStore(
    coordinator.subscribe,
    coordinator.getSnapshot,
    coordinator.getSnapshot,
  );
  if (!action) return null;

  return (
    <aside className="global-error-notice" role="alert" aria-live="assertive">
      <span>
        {action.message} {actionLabels[action.kind]}
        {action.requestId ? `（请求编号：${action.requestId}）` : null}
      </span>
      <button type="button" onClick={coordinator.clear} aria-label="关闭错误提示">
        关闭
      </button>
    </aside>
  );
}
