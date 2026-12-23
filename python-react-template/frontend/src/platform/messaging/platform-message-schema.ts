import { z } from 'zod';

const themeSchema = z.enum(['light', 'dark', 'auto']);
const contextSchema = z.record(z.string(), z.unknown());

export const platformMessageTypes = [
  'platform:init',
  'platform:set-theme',
  'platform:set-context',
  'platform:refresh-token',
] as const;

export const appMessageTypes = ['app:ready', 'app:resize', 'app:navigate', 'app:error'] as const;

export const platformMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('platform:init'),
    payload: z.object({
      theme: themeSchema.optional(),
      token: z.string().min(1).optional(),
      context: contextSchema.optional(),
    }),
  }),
  z.object({
    type: z.literal('platform:set-theme'),
    payload: z.object({ theme: themeSchema }),
  }),
  z.object({
    type: z.literal('platform:set-context'),
    payload: z.object({ context: contextSchema }),
  }),
  z.object({
    type: z.literal('platform:refresh-token'),
    payload: z.object({ token: z.string().min(1) }),
  }),
]);

export const appMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('app:ready'),
    payload: z.object({ appId: z.string().min(1) }),
  }),
  z.object({
    type: z.literal('app:resize'),
    payload: z.object({ height: z.number().int().positive() }),
  }),
  z.object({
    type: z.literal('app:navigate'),
    payload: z.object({ path: z.string().min(1) }),
  }),
  z.object({
    type: z.literal('app:error'),
    payload: z.object({
      code: z.string().min(1),
      message: z.string().min(1),
      source: z.enum(['http', 'query', 'mutation', 'react', 'startup']),
      status: z.number().int().nonnegative(),
      retryable: z.boolean(),
      requestId: z.string().min(1).optional(),
    }),
  }),
]);

export type PlatformMessage = z.infer<typeof platformMessageSchema>;
export type AppMessage = z.infer<typeof appMessageSchema>;

export function createAppMessage(message: AppMessage): AppMessage {
  return appMessageSchema.parse(message);
}
