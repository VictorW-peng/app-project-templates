import { z } from 'zod';

export const manifestSchema = z.object({
  schemaVersion: z.literal('1.0.0'),
  appId: z.string().min(1),
  name: z.string().min(1),
  version: z.string().min(1),
  description: z.string().min(1),
  icon: z.string().min(1),
  entry: z.object({
    standaloneUrl: z.string().min(1),
    embedUrl: z.string().min(1),
    manifestUrl: z.string().min(1),
  }),
  integrationMode: z.array(z.enum(['url', 'iframe'])).min(1),
  authMode: z.literal('bearer-postmessage'),
  capabilities: z.object({
    supportsPostMessage: z.boolean(),
    supportsThemeSync: z.boolean(),
    supportsAutoResize: z.boolean(),
  }),
  preferredSize: z.object({
    minWidth: z.number().int().positive(),
    minHeight: z.number().int().positive(),
  }),
});

export type AppManifest = z.infer<typeof manifestSchema>;
