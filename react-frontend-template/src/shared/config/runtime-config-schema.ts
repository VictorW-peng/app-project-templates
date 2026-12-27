import { z } from 'zod';
import { browserApiPath } from './deployment-paths';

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
        loginMode: z.enum(['local', 'xinjing']).optional(),
        localLoginEnabled: z.boolean().optional(),
        loginPath: z.string().regex(/^\/[A-Za-z0-9](?:[A-Za-z0-9/_-]*[A-Za-z0-9_-])?$/),
        /** 仅用于由宿主传入脚本令牌的嵌入模式。 */
        tokenStorage: z.enum(['memory', 'session-storage']).optional(),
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
    const standalone = config.platform.embedMode === 'standalone';
    if (
      config.auth.loginMode === 'xinjing' &&
      (!standalone || config.auth.loginPath !== '/login')
    ) {
      context.addIssue({
        code: 'custom',
        path: ['auth'],
        message: 'Xinjing requires standalone /login',
      });
    }
    if (!config.auth.loginMode && config.auth.localLoginEnabled !== undefined) {
      context.addIssue({
        code: 'custom',
        path: ['auth', 'loginMode'],
        message: 'Missing login mode',
      });
    }
    if (standalone && (!config.auth.required || config.auth.tokenStorage !== undefined)) {
      context.addIssue({
        code: 'custom',
        path: ['auth'],
        message: 'Standalone applications require a browser session',
      });
    }
    if (standalone && !browserApiPath.test(config.api.baseUrl)) {
      context.addIssue({
        code: 'custom',
        path: ['api', 'baseUrl'],
        message: 'Expected a same-origin API path',
      });
    }
    if ((standalone || config.app.env !== 'local') && config.permissions.localDefaults.length > 0) {
      context.addIssue({
        code: 'custom',
        path: ['permissions', 'localDefaults'],
        message: 'Local grants are restricted to local embeds',
      });
    }
  });

export type RuntimeConfig = z.infer<typeof runtimeConfigSchema>;
