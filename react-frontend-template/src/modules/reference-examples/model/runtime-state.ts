import { z } from 'zod';

interface RuntimeStateCreate {
  component: string;
  status: string;
}

interface RuntimeStateUpdate {
  component?: string;
  status?: string;
}

export interface RuntimeStateItem extends RuntimeStateCreate {
  id: number;
  version: number;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
}

export interface RuntimeStatePage {
  items: RuntimeStateItem[];
  limit: number;
  next_cursor: number | null;
  has_more: boolean;
}

const componentNameSchema = z.string().trim().min(1).max(120);
const statusNameSchema = z.string().trim().min(1).max(50);

export const runtimeStateCreateSchema: z.ZodType<RuntimeStateCreate> = z.object({
  component: componentNameSchema,
  status: statusNameSchema,
});

export const runtimeStateUpdateSchema: z.ZodType<RuntimeStateUpdate> = z
  .object({
    component: componentNameSchema.optional(),
    status: statusNameSchema.optional(),
  })
  .refine((value) => value.component !== undefined || value.status !== undefined, {
    message: '至少修改一个字段',
  });

export const runtimeStateItemSchema: z.ZodType<RuntimeStateItem> = z.object({
  id: z.number().int().positive(),
  component: componentNameSchema,
  status: statusNameSchema,
  version: z.number().int().nonnegative(),
  created_at: z.iso.datetime(),
  updated_at: z.iso.datetime(),
  created_by: z.string().nullable(),
  updated_by: z.string().nullable(),
});

export const runtimeStatePageSchema: z.ZodType<RuntimeStatePage> = z.object({
  items: z.array(runtimeStateItemSchema),
  limit: z.number().int().min(1).max(100),
  next_cursor: z.number().int().positive().nullable(),
  has_more: z.boolean(),
});

export type RuntimeStateDraft = RuntimeStateCreate;

export interface RuntimeStateFilter {
  limit: number;
  cursor?: number;
  component?: string;
  status?: string;
  sortOrder: 'asc' | 'desc';
}
