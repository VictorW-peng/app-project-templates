import { z } from 'zod';

import type {
  RuntimeStateCreate as GeneratedRuntimeStateCreate,
  RuntimeStateItem as GeneratedRuntimeStateItem,
  RuntimeStatePage as GeneratedRuntimeStatePage,
  RuntimeStateUpdate as GeneratedRuntimeStateUpdate,
} from '../../../generated/api';

const componentNameSchema = z.string().trim().min(1).max(120);
const statusNameSchema = z.string().trim().min(1).max(50);

export const runtimeStateCreateSchema: z.ZodType<GeneratedRuntimeStateCreate> = z.object({
  component: componentNameSchema,
  status: statusNameSchema,
});

export const runtimeStateUpdateSchema: z.ZodType<GeneratedRuntimeStateUpdate> = z
  .object({
    component: componentNameSchema.optional(),
    status: statusNameSchema.optional(),
  })
  .refine((value) => value.component !== undefined || value.status !== undefined, {
    message: '至少修改一个字段',
  });

export const runtimeStateItemSchema: z.ZodType<GeneratedRuntimeStateItem> = z.object({
  id: z.number().int().positive(),
  component: componentNameSchema,
  status: statusNameSchema,
  version: z.number().int().nonnegative(),
  created_at: z.iso.datetime(),
  updated_at: z.iso.datetime(),
  created_by: z.string().nullable(),
  updated_by: z.string().nullable(),
});

export const runtimeStatePageSchema: z.ZodType<GeneratedRuntimeStatePage> = z.object({
  items: z.array(runtimeStateItemSchema),
  limit: z.number().int().min(1).max(100),
  next_cursor: z.number().int().positive().nullable(),
  has_more: z.boolean(),
});

export type RuntimeStateItem = GeneratedRuntimeStateItem;
export type RuntimeStatePage = GeneratedRuntimeStatePage;
export type RuntimeStateDraft = GeneratedRuntimeStateCreate;

export interface RuntimeStateFilter {
  limit: number;
  cursor?: number;
  component?: string;
  status?: string;
  sortOrder: 'asc' | 'desc';
}
