import { z } from 'zod';

export const appEnvironments = ['local', 'test', 'production'] as const;
export const embedModes = ['standalone', 'iframe'] as const;
export const integrationAdapterKinds = ['native', 'iframe'] as const;
export const themeModes = ['light', 'dark', 'auto'] as const;
const permissionName = z
  .string()
  .min(1)
  .max(120)
  .regex(/^(?:\*|[a-z][a-z0-9-]*(?::(?:\*|[a-z][a-z0-9-]*))+)$/);

const httpUrl = z
  .string()
  .url()
  .refine((value) => /^https?:\/\//.test(value), {
    message: 'Only HTTP(S) URLs are supported',
  });
const apiBaseUrl = z
  .string()
  .min(1)
  .refine(
    (value) =>
      /^\/[A-Za-z0-9](?:[A-Za-z0-9/_-]*[A-Za-z0-9_-])?$/.test(value) || /^https?:\/\//.test(value),
    { message: 'API base URL must be an HTTP(S) URL or an absolute application path' },
  );

export const runtimeConfigSchema = z
  .object({
    app: z
      .object({
        id: z.string().min(1),
        name: z.string().min(1),
        env: z.enum(appEnvironments),
        version: z.string().min(1),
      })
      .strict(),
    platform: z
      .object({
        embedMode: z.enum(embedModes),
        enableThemeSync: z.boolean(),
        enableAutoResize: z.boolean(),
        postMessageOriginAllowlist: z.array(httpUrl),
      })
      .strict(),
    api: z
      .object({
        baseUrl: apiBaseUrl,
        timeoutMs: z.number().int().positive().max(120_000),
      })
      .strict(),
    auth: z
      .object({
        required: z.boolean(),
        loginPath: z.string().regex(/^\/[A-Za-z0-9](?:[A-Za-z0-9/_-]*[A-Za-z0-9_-])?$/),
        /** 令牌保存策略；memory 默认，standalone 可选 session-storage 以保留刷新登录态。 */
        tokenStorage: z.enum(['memory', 'session-storage']).default('memory'),
      })
      .strict(),
    integration: z
      .object({
        defaultAdapter: z.enum(integrationAdapterKinds),
        iframeUrl: httpUrl.optional(),
      })
      .strict(),
    permissions: z
      .object({
        localDefaults: z.array(permissionName).max(256),
      })
      .strict(),
    ui: z
      .object({
        theme: z.enum(themeModes),
        brandColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
      })
      .strict(),
    observability: z.object({ consoleLog: z.boolean() }).strict(),
  })
  .strict()
  .superRefine((config, context) => {
    if (config.app.env !== 'local' && config.permissions.localDefaults.length > 0) {
      context.addIssue({
        code: 'custom',
        path: ['permissions', 'localDefaults'],
        message: 'non-local environments cannot grant local default permissions',
      });
    }
  });

export type RuntimeConfig = z.infer<typeof runtimeConfigSchema>;
