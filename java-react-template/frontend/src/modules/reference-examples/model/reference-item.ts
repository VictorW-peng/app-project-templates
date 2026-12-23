import { z } from 'zod';

export const referenceItemCategorySchema = z.enum(['analysis', 'automation', 'knowledge']);
export const referenceItemStatusSchema = z.enum(['enabled', 'disabled']);

export const referenceItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2).max(40),
  category: referenceItemCategorySchema,
  status: referenceItemStatusSchema,
  owner: z.string().trim().min(2).max(20),
  updatedAt: z.iso.datetime(),
});

export const referenceItemDraftSchema = referenceItemSchema.omit({
  id: true,
  updatedAt: true,
});

export const referenceItemPageSchema = z.object({
  items: z.array(referenceItemSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});

export type ReferenceItem = z.infer<typeof referenceItemSchema>;
export type ReferenceItemDraft = z.infer<typeof referenceItemDraftSchema>;
export type ReferenceItemPage = z.infer<typeof referenceItemPageSchema>;
export type ReferenceItemCategory = z.infer<typeof referenceItemCategorySchema>;
export type ReferenceItemStatus = z.infer<typeof referenceItemStatusSchema>;

export interface ReferenceItemFilter {
  keyword: string;
  status: ReferenceItemStatus | 'all';
  page: number;
  pageSize: number;
}

export const referenceCategoryLabels: Record<ReferenceItemCategory, string> = {
  analysis: '智能分析',
  automation: '流程自动化',
  knowledge: '知识应用',
};

export const referenceStatusLabels: Record<ReferenceItemStatus, string> = {
  enabled: '已启用',
  disabled: '已停用',
};
