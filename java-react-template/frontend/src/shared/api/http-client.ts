import { apiErrorFromResponse, normalizeApiError } from './api-error';

export { ApiError, getApiErrorMessage, normalizeApiError } from './api-error';

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

export interface HttpClient {
  request<T>(path: string, init?: RequestInit): Promise<T>;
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
  fetcher?: Fetcher;
  createRequestId?: () => string;
}): HttpClient {
  const fetcher = options.fetcher ?? fetch;
  const createRequestId = options.createRequestId ?? createDefaultRequestId;

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set('Accept', 'application/json');
    if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    const token = options.getToken?.();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    if (!headers.has('X-Request-ID')) {
      headers.set('X-Request-ID', createRequestId());
    }
    const requestId = headers.get('X-Request-ID') ?? undefined;

    let response: Response;
    try {
      response = await fetcher(joinUrl(options.baseUrl, path), {
        ...init,
        headers,
        signal: init.signal ?? AbortSignal.timeout(options.timeoutMs),
      });
    } catch (error) {
      throw normalizeApiError(error);
    }
    const body = await readJson(response);

    if (!response.ok) {
      throw apiErrorFromResponse(response.status, body, {
        requestId: response.headers.get('X-Request-ID') ?? requestId,
      });
    }
    return body as T;
  }

  const withJsonBody = (body: unknown, init: RequestInit = {}): RequestInit => ({
    ...init,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  async function download(path: string, init: RequestInit = {}): Promise<Blob> {
    const headers = new Headers(init.headers);
    headers.set('Accept', 'application/octet-stream, application/json');
    const token = options.getToken?.();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (!headers.has('X-Request-ID')) {
      headers.set('X-Request-ID', createRequestId());
    }
    let response: Response;
    try {
      response = await fetcher(joinUrl(options.baseUrl, path), {
        ...init,
        headers,
        signal: init.signal ?? AbortSignal.timeout(options.timeoutMs),
      });
    } catch (error) {
      throw normalizeApiError(error);
    }
    if (!response.ok) {
      throw apiErrorFromResponse(response.status, await readJson(response), {
        requestId: response.headers.get('X-Request-ID') ?? undefined,
      });
    }
    if ((response.headers.get('content-type') ?? '').includes('application/json')) {
      throw apiErrorFromResponse(400, await response.json(), {
        requestId: response.headers.get('X-Request-ID') ?? undefined,
      });
    }
    return response.blob();
  }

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
    download,
  };
}

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
}

function createDefaultRequestId(): string {
  return crypto.randomUUID?.() || `${Date.now()}`;
}

async function readJson(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;
  const contentType = response.headers.get('content-type') ?? '';
  return contentType.includes('application/json') ? response.json() : undefined;
}
