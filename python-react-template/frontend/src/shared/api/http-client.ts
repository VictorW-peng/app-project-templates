import { apiErrorFromResponse, normalizeApiError } from './api-error';

export { ApiError, getApiErrorMessage, normalizeApiError } from './api-error';

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

export interface HttpClient {
  request<T>(path: string, init?: RequestInit): Promise<T>;
  get<T>(path: string, init?: RequestInit): Promise<T>;
  post<T>(path: string, body?: unknown, init?: RequestInit): Promise<T>;
  put<T>(path: string, body?: unknown, init?: RequestInit): Promise<T>;
  patch<T>(path: string, body?: unknown, init?: RequestInit): Promise<T>;
  delete<T>(path: string, init?: RequestInit): Promise<T>;
}

export function createHttpClient(options: {
  baseUrl: string;
  timeoutMs: number;
  getToken?: () => string | undefined;
  fetcher?: Fetcher;
  createRequestId?: () => string;
}): HttpClient {
  const fetcher = options.fetcher ?? fetch;

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set('Accept', 'application/json');
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    const token = options.getToken?.();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    if (!headers.has('X-Request-ID')) {
      headers.set('X-Request-ID', options.createRequestId?.() ?? crypto.randomUUID());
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

  return {
    request,
    get: <T>(path: string, init?: RequestInit) => request<T>(path, { ...init, method: 'GET' }),
    post: <T>(path: string, body?: unknown, init?: RequestInit) =>
      request<T>(path, { ...withJsonBody(body, init), method: 'POST' }),
    put: <T>(path: string, body?: unknown, init?: RequestInit) =>
      request<T>(path, { ...withJsonBody(body, init), method: 'PUT' }),
    patch: <T>(path: string, body?: unknown, init?: RequestInit) =>
      request<T>(path, { ...withJsonBody(body, init), method: 'PATCH' }),
    delete: <T>(path: string, init?: RequestInit) =>
      request<T>(path, { ...init, method: 'DELETE' }),
  };
}

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
}

async function readJson(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;
  const contentType = response.headers.get('content-type') ?? '';
  return contentType.includes('application/json') ? response.json() : undefined;
}
