import { z } from 'zod';

import { ApiError } from './api-error';

const envelopeSchema = z
  .object({
    code: z.number(),
    msg: z.string().optional(),
  })
  .passthrough();

export type ApiEnvelope = z.infer<typeof envelopeSchema>;

export function parseApiEnvelope(value: unknown): ApiEnvelope {
  const parsed = envelopeSchema.safeParse(value);
  if (!parsed.success) {
    throw new ApiError({
      code: 'invalid_response',
      status: 502,
      userMessage: '服务返回了无法识别的数据。',
      details: parsed.error.flatten(),
    });
  }
  if (parsed.data.code !== 200) {
    const status = parsed.data.code === 401 ? 401 : parsed.data.code === 403 ? 403 : 400;
    throw new ApiError({
      code: `api_${parsed.data.code}`,
      status,
      userMessage: parsed.data.msg || '操作失败，请稍后重试。',
      details: parsed.data,
    });
  }
  return parsed.data;
}

export function parseApiData<T>(value: unknown, schema: z.ZodType<T>): T {
  const envelope = parseApiEnvelope(value);
  const parsed = schema.safeParse(envelope.data);
  if (!parsed.success) {
    throw new ApiError({
      code: 'invalid_response',
      status: 502,
      userMessage: '服务返回的数据结构与接口契约不一致。',
      details: parsed.error.flatten(),
    });
  }
  return parsed.data;
}

export function parseApiRows<T>(
  value: unknown,
  itemSchema: z.ZodType<T>,
): { rows: T[]; total: number } {
  const envelope = parseApiEnvelope(value);
  const parsed = z.array(itemSchema).safeParse(envelope.rows);
  if (!parsed.success || typeof envelope.total !== 'number') {
    throw new ApiError({
      code: 'invalid_response',
      status: 502,
      userMessage: '服务返回的分页数据结构不正确。',
      details: parsed.success ? envelope : parsed.error.flatten(),
    });
  }
  return { rows: parsed.data, total: envelope.total };
}

export function toQueryString(values: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, Array.isArray(value) ? value.join(',') : String(value));
  }
  return params.toString();
}
