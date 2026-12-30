import { isSessionExpired, normalizeApiError, type ApiError } from '../../shared/api/api-error';
import type { AuthApi, AuthUser, LoginInput } from './auth-api';
import { createAuthEvents } from './auth-events';

const entryFailures = ['pending', 'denied', 'disabled', 'error'] as const;
export type EntryFailure = (typeof entryFailures)[number];

const idleRecheckMs = 5 * 60 * 1000;
const activityEvents = ['pointerdown', 'keydown', 'click', 'submit', 'input'] as const;

export type SessionSnapshot =
  | { status: 'isolated'; result: EntryFailure; submitting: boolean }
  | { status: 'anonymous'; signedOut?: boolean }
  | { status: 'checking' }
  | { status: 'logging-in' | 'logging-out' }
  | { status: 'failed' | 'logout-failed'; error: ApiError }
  | {
      status: 'authenticated';
      user: AuthUser;
      expiresAt: number;
      revision: number;
      deniedPath?: string;
    };

function sameAccess(before: AuthUser, after: AuthUser) {
  const same = (a: string[], b: string[]) => {
    const sorted = [...b].sort();
    return a.length === b.length && [...a].sort().every((item, i) => item === sorted[i]);
  };
  return (
    before.id === after.id &&
    before.username === after.username &&
    same(before.roles, after.roles) &&
    same(before.permissions, after.permissions)
  );
}

export function createBrowserSession(options: {
  appId: string;
  environment: string;
  api: AuthApi;
  xinjing?: { base: string; allowLocal: boolean };
  reset: () => void;
}) {
  const events = createAuthEvents();
  const subscribers = new Set<() => void>();
  const channel =
    typeof BroadcastChannel === 'function'
      ? new BroadcastChannel(`auth:${options.appId}:${options.environment}`)
      : undefined;
  let snapshot: SessionSnapshot = { status: 'checking' };
  let previousId: number | undefined;
  let revision = 0;
  let lastActivityAt = 0;
  let silent: Promise<boolean> | undefined;
  let requests = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;

  function update(next: SessionSnapshot) {
    snapshot = next;
    for (const subscriber of subscribers) subscriber();
  }

  // 切换状态时取消旧请求并清缓存。即使底层忽略 abort，也只接受当前批次的结果。
  function begin(next: SessionSnapshot) {
    silent = undefined;
    clearTimeout(timer);
    requests.abort();
    requests = new AbortController();
    update(next);
    options.reset();
    return requests.signal;
  }

  function anonymous(signedOut = false) {
    begin(signedOut ? { status: 'anonymous', signedOut } : { status: 'anonymous' });
    const wasAuthenticated = previousId !== undefined;
    previousId = undefined;
    if (wasAuthenticated) events.emit({ type: 'logout' });
  }

  function scheduleExpiry(expiresAt: number) {
    const remaining = expiresAt - Date.now();
    if (remaining <= 0) {
      void recheck();
      return;
    }
    timer = setTimeout(() => scheduleExpiry(expiresAt), Math.min(remaining, 2_147_483_647));
  }

  async function verify(deniedPath?: string) {
    if (
      disposed ||
      snapshot.status === 'isolated' ||
      snapshot.status === 'logging-out' ||
      snapshot.status === 'logging-in'
    )
      return;
    // 退出未确认时，通知仅触发复核。同一成员仍保持遮挡，不能恢复旧页面。
    const failedLogout = snapshot.status === 'logout-failed' ? snapshot : undefined;
    if (snapshot.status === 'authenticated') events.emit({ type: 'invalidated' });
    const signal = begin(failedLogout ?? { status: 'checking' });
    const started = Date.now();
    try {
      const { user, expires_in } = await options.api.me();
      if (signal.aborted) return;
      const expiresAt = started + expires_in * 1000;
      if (expiresAt <= Date.now()) throw new DOMException('Expired response', 'TimeoutError');
      const previous = previousId;
      if (failedLogout && user.id === previous) return signal;
      revision++;
      if (previous !== undefined && previous !== user.id) events.emit({ type: 'switch' });
      previousId = user.id;
      lastActivityAt = Date.now();
      update({
        status: 'authenticated',
        user,
        revision,
        expiresAt,
        ...(deniedPath && user.id === previous ? { deniedPath } : {}),
      });
      scheduleExpiry(expiresAt);
      if (previous === undefined) events.emit({ type: 'login' });
    } catch (cause) {
      if (signal.aborted) return;
      const error = normalizeApiError(cause);
      if (isSessionExpired(error)) {
        anonymous();
      } else {
        update({ status: failedLogout ? 'logout-failed' : 'failed', error });
        events.emit({ type: 'restore-failed' });
      }
    }
  }

  // 闲置 5 分钟后首次有效交互触发静默核验：保留现场，受保护请求等待结果后决定放行或取消。
  async function silentCheck(
    baseline: Extract<SessionSnapshot, { status: 'authenticated' }>,
  ): Promise<boolean> {
    const signal = requests.signal;
    const started = Date.now();
    try {
      const { user, expires_in } = await options.api.me();
      if (signal.aborted || disposed) return false;
      const expiresAt = started + expires_in * 1000;
      if (expiresAt <= Date.now()) throw new DOMException('Expired response', 'TimeoutError');
      if (baseline.expiresAt > Date.now() && sameAccess(baseline.user, user)) {
        clearTimeout(timer);
        update({ ...baseline, user, expiresAt });
        scheduleExpiry(expiresAt);
        return true;
      }
      const switched = previousId !== undefined && previousId !== user.id;
      revision++;
      previousId = user.id;
      lastActivityAt = Date.now();
      begin({ status: 'authenticated', user, revision, expiresAt });
      events.emit({ type: switched ? 'switch' : 'invalidated' });
      scheduleExpiry(expiresAt);
      return false;
    } catch (cause) {
      if (signal.aborted || disposed) return false;
      const error = normalizeApiError(cause);
      if (isSessionExpired(error)) {
        anonymous();
      } else {
        begin({ status: 'failed', error });
        events.emit({ type: 'restore-failed' });
      }
      return false;
    } finally {
      if (requests.signal === signal) silent = undefined;
    }
  }

  async function recheck(deniedPath?: string) {
    await verify(deniedPath);
  }

  async function logout(expected = snapshot) {
    if (expected !== snapshot) return;
    if (disposed || (snapshot.status !== 'authenticated' && snapshot.status !== 'logout-failed'))
      throw new Error('Session unavailable');
    // 可能错过其他标签的通知。仅本次手动重试仍对应原成员时才发送退出。
    if (snapshot.status === 'logout-failed') {
      const confirmed = await verify();
      if (!confirmed || confirmed.aborted || snapshot !== expected) return;
    }
    events.emit({ type: 'invalidated' });
    const signal = begin({ status: 'logging-out' });
    try {
      await options.api.logout();
    } catch (cause) {
      const error = normalizeApiError(cause);
      if (signal.aborted) throw error;
      // 已无 Cookie 的 401 与过期凭据的 204 都表示浏览器已无可用会话。
      if (!isSessionExpired(error)) {
        update({ status: 'logout-failed', error });
        events.emit({ type: 'restore-failed' });
        throw error;
      }
    }
    if (signal.aborted) return;
    anonymous(true);
    channel?.postMessage('recheck');
  }

  async function login(input: LoginInput) {
    if (options.xinjing && !options.xinjing.allowLocal) throw new Error('Local login unavailable');
    if (snapshot.status === 'authenticated') await logout();
    const previous = snapshot;
    if (
      disposed ||
      (previous.status !== 'anonymous' && (previous.status !== 'isolated' || previous.submitting))
    )
      throw new Error('Session unavailable');
    const signal = begin(
      previous.status === 'isolated' ? { ...previous, submitting: true } : { status: 'logging-in' },
    );
    try {
      await options.api.login(input);
    } catch (cause) {
      if (!signal.aborted) update(previous);
      throw cause;
    }
    if (signal.aborted) return;
    if (previous.status === 'isolated') history.replaceState(history.state, '', location.pathname);
    channel?.postMessage('recheck');
    update({ status: 'checking' });
    await recheck();
  }

  function handleAccessError(error: ApiError, sourcePath: string) {
    if (snapshot.status !== 'authenticated') return;
    if (isSessionExpired(error)) {
      anonymous();
      channel?.postMessage('recheck');
    } else if (error.status === 403) {
      void recheck(sourcePath);
    }
  }

  // 片段仅标识本标签的落地结果。失败不退出、不广播，刷新也不能借用共享 Cookie。
  function readLanding(): 'isolated' | 'entered' | 'ordinary' {
    const entry = options.xinjing;
    if (!entry || disposed) return 'ordinary';
    const login = entry.base + 'login';
    const result =
      location.pathname === login && !location.search
        ? entryFailures.find((value) => location.hash === '#xj-' + value)
        : undefined;
    if (snapshot.status === 'isolated') {
      if (!result) history.replaceState(history.state, '', login + '#xj-' + snapshot.result);
      if (!result || result === snapshot.result) return 'isolated';
    }
    if (result) {
      if (previousId !== undefined) events.emit({ type: 'invalidated' });
      previousId = undefined;
      begin({ status: 'isolated', result, submitting: false });
      return 'isolated';
    }
    if (
      location.pathname === entry.base + 'app' &&
      !location.search &&
      location.hash === '#xj-entered'
    ) {
      history.replaceState(history.state, '', location.pathname);
      channel?.postMessage('recheck');
      return 'entered';
    }
    return 'ordinary';
  }

  async function start() {
    if (readLanding() !== 'isolated') await recheck();
  }

  const onHistory = () => {
    if (readLanding() === 'entered') void recheck();
  };
  const onFocus = () => {
    const result = readLanding();
    if (result === 'isolated') return;
    if (
      result === 'entered' ||
      snapshot.status === 'logout-failed' ||
      (snapshot.status === 'authenticated' && snapshot.expiresAt <= Date.now())
    ) {
      void recheck();
    }
  };
  const onActivity = () => {
    if (disposed || snapshot.status !== 'authenticated') return;
    const now = Date.now();
    if (snapshot.expiresAt <= now) {
      void recheck();
      return;
    }
    const idle = now - lastActivityAt >= idleRecheckMs;
    lastActivityAt = now;
    if (idle && !silent) silent = silentCheck(snapshot);
  };
  const onPageShow = (event: PageTransitionEvent) => {
    if (event.persisted) void start();
  };
  if (options.xinjing) {
    window.addEventListener('popstate', onHistory);
    window.addEventListener('hashchange', onHistory);
  }
  window.addEventListener('focus', onFocus);
  window.addEventListener('pageshow', onPageShow);
  for (const event of activityEvents) window.addEventListener(event, onActivity, true);
  if (channel)
    channel.onmessage = ({ data }) => {
      if (data === 'recheck') void start();
    };

  return {
    start,
    login,
    logout,
    recheck,
    handleAccessError,
    getSignal(protectedRequest: boolean): AbortSignal | Promise<AbortSignal> {
      if (!protectedRequest) return requests.signal;
      if (snapshot.status !== 'authenticated') {
        throw normalizeApiError(new DOMException('', 'AbortError'));
      }
      if (snapshot.expiresAt <= Date.now()) {
        void recheck();
        throw normalizeApiError(new DOMException('', 'AbortError'));
      }
      if (!silent) return requests.signal;
      const currentSignal = requests.signal;
      const pendingCheck = silent;
      return pendingCheck.then((ok) => {
        if (
          !ok ||
          currentSignal.aborted ||
          snapshot.status !== 'authenticated' ||
          snapshot.expiresAt <= Date.now()
        ) {
          throw normalizeApiError(new DOMException('', 'AbortError'));
        }
        return requests.signal;
      });
    },
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      subscribers.add(listener);
      return () => {
        subscribers.delete(listener);
      };
    },
    subscribeIdentity: events.subscribe,
    dispose() {
      if (disposed) return;
      disposed = true;
      silent = undefined;
      clearTimeout(timer);
      requests.abort();
      window.removeEventListener('popstate', onHistory);
      window.removeEventListener('hashchange', onHistory);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('pageshow', onPageShow);
      for (const event of activityEvents) window.removeEventListener(event, onActivity, true);
      channel?.close();
      subscribers.clear();
    },
  };
}

export type BrowserSession = ReturnType<typeof createBrowserSession>;
