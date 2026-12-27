import { z } from 'zod';

const apiErrorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});

const businessErrorSchema = z.object({
  code: z.number().int(),
  msg: z.string(),
  errorCode: z.string().regex(/^[A-Z]+\.[A-Z_]+$/),
});

export function isSessionExpired(error: ApiError) {
  return (
    error.status === 401 && (error.code === 'unauthenticated' || error.code === 'AUTH.UNAUTHORIZED')
  );
}

const codeMessages: Readonly<Record<string, string>> = {
  invalid_request: '请求内容不正确，请检查后重试。',
  validation_error: '部分输入不符合要求，请检查后重试。',
  resource_not_found: '请求的数据不存在或已被删除。',
  resource_already_exists: '相同的数据已经存在。',
  resource_version_conflict: '数据已被其他人修改，请刷新后重试。',
  invalid_credentials: '用户名或密码不正确。',
  account_locked: '登录已被拒绝，请稍后重试或联系管理员。',
};

export interface ApiErrorOptions {
  code: string;
  status: number;
  userMessage: string;
  details?: unknown;
  retryable?: boolean;
  requestId?: string;
  cause?: unknown;
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly userMessage: string;
  readonly details?: unknown;
  readonly retryable: boolean;
  readonly requestId?: string;

  constructor(options: ApiErrorOptions) {
    super(options.userMessage, { cause: options.cause });
    this.name = 'ApiError';
    this.code = options.code;
    this.status = options.status;
    this.userMessage = options.userMessage;
    this.details = options.details;
    this.retryable = options.retryable ?? isRetryableStatus(options.status);
    this.requestId = options.requestId;
  }
}

export function apiErrorFromResponse(
  status: number,
  body: unknown,
  context: { requestId?: string } = {},
): ApiError {
  const parsed = apiErrorEnvelopeSchema.safeParse(body);
  const business = businessErrorSchema.safeParse(body);
  const code = parsed.success
    ? parsed.data.error.code
    : business.success && business.data.code === status
      ? business.data.errorCode
      : statusCode(status);

  return new ApiError({
    code,
    status,
    userMessage: codeMessages[code] ?? statusMessage(status),
    details: parsed.success ? parsed.data.error.details : undefined,
    requestId: context.requestId,
  });
}

export function normalizeApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  if (error instanceof DOMException && error.name === 'TimeoutError') {
    return new ApiError({
      code: 'request_timeout',
      status: 0,
      userMessage: '请求超时，请稍后重试。',
      retryable: true,
      cause: error,
    });
  }
  if (error instanceof DOMException && error.name === 'AbortError') {
    return new ApiError({
      code: 'request_cancelled',
      status: 0,
      userMessage: '请求已取消。',
      retryable: false,
      cause: error,
    });
  }
  if (error instanceof TypeError) {
    return new ApiError({
      code: 'network_error',
      status: 0,
      userMessage: '网络连接异常，请稍后重试。',
      retryable: true,
      cause: error,
    });
  }

  return new ApiError({
    code: 'unknown_error',
    status: 0,
    userMessage: '操作失败，请稍后重试。',
    retryable: false,
    cause: error,
  });
}

export function getApiErrorMessage(
  error: unknown,
  businessMessages: Readonly<Record<string, string>> = {},
): string {
  const normalized = normalizeApiError(error);
  return businessMessages[normalized.code] ?? normalized.userMessage;
}

function isRetryableStatus(status: number): boolean {
  return status === 0 || status === 408 || status === 429 || status >= 500;
}

function statusCode(status: number): string {
  if (status === 401) return 'unauthenticated';
  if (status === 403) return 'permission_denied';
  if (status === 404) return 'resource_not_found';
  if (status === 409) return 'resource_version_conflict';
  if (status === 422) return 'validation_error';
  return 'http_error';
}

function statusMessage(status: number): string {
  if (status === 400) return '请求内容不正确，请检查后重试。';
  if (status === 401) return '登录状态已失效，请重新登录。';
  if (status === 403) return '你没有执行此操作的权限。';
  if (status === 404) return codeMessages.resource_not_found;
  if (status === 409) return codeMessages.resource_version_conflict;
  if (status === 422) return codeMessages.validation_error;
  if (status === 429) return '操作过于频繁，请稍后重试。';
  if (status >= 500) return '服务暂时不可用，请稍后重试。';
  return '请求失败，请稍后重试。';
}
