import { browserApiPath } from '../config/deployment-paths';
import { apiErrorFromResponse, normalizeApiError, ApiError } from './api-error';

export { ApiError, getApiErrorMessage, normalizeApiError } from './api-error';

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

type RequestOptions = RequestInit & { expectedStatus?: number };

export interface HttpClient {
  request<T>(path: string, init?: RequestOptions): Promise<T>;
  get<T>(path: string, init?: RequestInit): Promise<T>;
  post<T>(path: string, body?: unknown, init?: RequestInit): Promise<T>;
  put<T>(path: string, body?: unknown, init?: RequestInit): Promise<T>;
  patch<T>(path: string, body?: unknown, init?: RequestInit): Promise<T>;
  postForm<T>(path: string, body: FormData, init?: RequestInit): Promise<T>;
  delete<T>(path: string, init?: RequestInit): Promise<T>;
  download(path: string, init?: RequestInit): Promise<Blob>;
}

export function createHttpClient(options: {
  baseUrl: string;
  timeoutMs: number;
  getToken?: () => string | undefined;
  getSessionSignal?: (
    protectedRequest: boolean,
  ) => AbortSignal | Promise<AbortSignal | undefined> | undefined;
  onAccessError?: (error: ApiError, sourcePath: string) => void;
  fetcher?: Fetcher;
  createRequestId?: () => string;
}): HttpClient {
  const fetcher = options.fetcher ?? fetch;
  const createRequestId = options.createRequestId ?? createDefaultRequestId;

  // 只有嵌入模式显式提供脚本令牌。独立网页从不读取、写入或转发脚本凭据。
  const browser = !options.getToken;
  if (browser && !browserApiPath.test(options.baseUrl)) throw new Error('Invalid browser API path');

  async function send<T>(
    path: string,
    { expectedStatus, ...init }: RequestOptions,
    download: boolean,
  ): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set(
      'Accept',
      download ? 'application/octet-stream, application/json' : 'application/json',
    );
    if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    const url = joinUrl(options.baseUrl, path);
    if (browser) {
      const resolved = new URL(url, window.location.origin);
      if (!resolved.pathname.startsWith(options.baseUrl + '/'))
        throw new Error('Invalid browser API request');
      headers.delete('Authorization');
      headers.delete('Cookie');
      headers.delete('X-App-Client');
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(init.method?.toUpperCase() ?? 'GET')) {
        headers.set('X-App-Client', 'browser');
      }
    } else {
      const token = options.getToken?.();
      if (token) headers.set('Authorization', `Bearer ${token}`);
    }
    if (!headers.has('X-Request-ID')) headers.set('X-Request-ID', createRequestId());
    const protectedRequest = !/^\/?auth\/(?:login|me|logout)(?:\?|$)/.test(path);
    // 只保留发起页路径。异步回包时页面可能已切换。
    const sourcePath = window.location.pathname;
    let signal: AbortSignal | undefined;
    try {
      init.signal?.throwIfAborted();
      const rawSession = options.getSessionSignal?.(protectedRequest);
      const session =
        rawSession instanceof Promise
          ? await awaitWithAbort(rawSession, init.signal ?? undefined)
          : rawSession;
      const signals = [AbortSignal.timeout(options.timeoutMs)];
      if (session) signals.push(session);
      if (init.signal) signals.push(init.signal);
      signal = AbortSignal.any(signals);
      signal.throwIfAborted();
      const response = await fetcher(url, {
        ...init,
        headers,
        signal,
        ...(browser
          ? {
              credentials: 'same-origin',
              mode: 'same-origin',
              redirect: 'error',
              cache: 'no-store',
            }
          : {}),
      });
      signal.throwIfAborted();
      const requestId =
        response.headers.get('X-Request-ID') ?? headers.get('X-Request-ID') ?? undefined;
      const json = (response.headers.get('content-type') ?? '').includes('application/json');
      const body =
        response.ok && download && !json ? await response.blob() : await readJson(response);
      signal.throwIfAborted();
      if (
        !response.ok ||
        (download && json) ||
        (expectedStatus !== undefined && response.status !== expectedStatus)
      ) {
        const error = apiErrorFromResponse(response.ok ? 400 : response.status, body, {
          requestId,
        });
        if ((error.status === 401 || error.status === 403) && protectedRequest) {
          options.onAccessError?.(error, sourcePath);
        }
        throw error;
      }
      return body as T;
    } catch (error) {
      if (!(error instanceof ApiError) && (signal?.aborted || init.signal?.aborted)) {
        const aborted = signal?.aborted ? signal : init.signal!;
        const name = aborted.reason?.name === 'TimeoutError' ? 'TimeoutError' : 'AbortError';
        throw normalizeApiError(new DOMException('', name));
      }
      throw normalizeApiError(error);
    }
  }

  function request<T>(path: string, init: RequestOptions = {}): Promise<T> {
    return send<T>(path, init, false);
  }

  const withJsonBody = (body: unknown, init: RequestInit = {}): RequestInit => ({
    ...init,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  return {
    request,
    get: <T>(path: string, init?: RequestInit) => request<T>(path, { ...init, method: 'GET' }),
    post: <T>(path: string, body?: unknown, init?: RequestInit) =>
      request<T>(path, { ...withJsonBody(body, init), method: 'POST' }),
    put: <T>(path: string, body?: unknown, init?: RequestInit) =>
      request<T>(path, { ...withJsonBody(body, init), method: 'PUT' }),
    patch: <T>(path: string, body?: unknown, init?: RequestInit) =>
      request<T>(path, { ...withJsonBody(body, init), method: 'PATCH' }),
    postForm: <T>(path: string, body: FormData, init?: RequestInit) =>
      request<T>(path, { ...init, body, method: 'POST' }),
    delete: <T>(path: string, init?: RequestInit) =>
      request<T>(path, { ...init, method: 'DELETE' }),
    download: (path, init) => send<Blob>(path, init ?? {}, true),
  };
}

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
}

function createDefaultRequestId(): string {
  return crypto.randomUUID?.() || `${Date.now()}`;
}

function awaitWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(signal.reason ?? new DOMException('', 'AbortError'));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason ?? new DOMException('', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (result) => {
        signal.removeEventListener('abort', onAbort);
        resolve(result);
      },
      (error) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

async function readJson(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;
  const contentType = response.headers.get('content-type') ?? '';
  return contentType.includes('application/json') ? response.json() : undefined;
}
