import { z } from 'zod';

const success = z.object({ code: z.literal(200), msg: z.string() });
export const dataResponse = <T extends z.ZodType>(data: T) => success.extend({ data });
export const pageResponse = <T extends z.ZodType>(item: T) =>
  success.extend({ rows: z.array(item), total: z.number().int().nonnegative() });
export const resourceId = z.number().int().positive();
export const roleOptionSchema = z.object({ id: resourceId, key: z.string(), name: z.string() });
export const pageSize = 10;
export const pageQuery = (page: number, size = pageSize) =>
  new URLSearchParams({ pageNum: String(page), pageSize: String(size) }).toString();
