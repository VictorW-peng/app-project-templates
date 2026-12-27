import { describe, expect, it } from 'vitest';

import {
  ApiError,
  apiErrorFromResponse,
  getApiErrorMessage,
  normalizeApiError,
} from '../../src/shared/api/api-error';

describe('API error model', () => {
  it('keeps stable Java codes but never echoes msg or trusts mismatched status', () => {
    const body = { code: 409, msg: 'private', errorCode: 'COMMON.CONFLICT' };
    expect(apiErrorFromResponse(409, body).code).toBe('COMMON.CONFLICT');
    expect(apiErrorFromResponse(409, body).message).not.toContain('private');
    expect(apiErrorFromResponse(403, body).code).toBe('permission_denied');
  });

  it('maps backend codes to stable user-facing messages', () => {
    const error = apiErrorFromResponse(409, {
      error: {
        code: 'resource_version_conflict',
        message: 'row version 7 did not match version 8',
        details: { expected: 7 },
      },
    });

    expect(error).toMatchObject({
      code: 'resource_version_conflict',
      status: 409,
      userMessage: '数据已被其他人修改，请刷新后重试。',
      retryable: false,
      details: { expected: 7 },
    });
    expect(error.message).not.toContain('version 7');
  });

  it('allows a business module to override a known code without handling transport details', () => {
    const error = new ApiError({
      code: 'resource_already_exists',
      status: 409,
      userMessage: '相同的数据已经存在。',
    });

    expect(
      getApiErrorMessage(error, { resource_already_exists: '应用名称已存在，请更换名称。' }),
    ).toBe('应用名称已存在，请更换名称。');
  });

  it('does not leak unknown exception messages', () => {
    const error = normalizeApiError(new Error('password=secret'));

    expect(error.code).toBe('unknown_error');
    expect(error.message).toBe('操作失败，请稍后重试。');
    expect(error.message).not.toContain('secret');
  });
});
