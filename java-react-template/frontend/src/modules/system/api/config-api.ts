import { z } from 'zod';

import type { HttpClient } from '../../../shared/api/http-client';
import { parseApiData, parseApiEnvelope, parseApiRows, toQueryString } from '../../../shared/api/platform-client';

const configSchema = z.object({
  configId: z.number(),
  configName: z.string(),
  configKey: z.string(),
  configValue: z.string(),
  configType: z.string(),
  createBy: z.string().nullable().optional(),
  createTime: z.string().nullable().optional(),
  updateBy: z.string().nullable().optional(),
  updateTime: z.string().nullable().optional(),
  remark: z.string().nullable().optional(),
}).passthrough();

export type SystemConfig = z.infer<typeof configSchema>;

export type SystemConfigDraft = {
  configName: string;
  configKey: string;
  configValue: string;
  configType: string;
  remark?: string;
};

export type SystemConfigQuery = {
  pageNum?: number;
  pageSize?: number;
  configName?: string;
  configKey?: string;
  configType?: string;
  beginTime?: string;
  endTime?: string;
};

export function createConfigApi(client: HttpClient) {
  return {
    async listConfigs(query: SystemConfigQuery = {}) {
      return parseApiRows(
        await client.get(`/system/config/list?${toQueryString(query)}`),
        configSchema,
      );
    },
    async getConfig(configId: number) {
      return parseApiData(await client.get(`/system/config/${configId}`), configSchema);
    },
    async createConfig(body: SystemConfigDraft) {
      parseApiEnvelope(await client.post('/system/config', body));
    },
    async updateConfig(body: Partial<SystemConfigDraft> & { configId: number }) {
      parseApiEnvelope(await client.put('/system/config', body));
    },
    async deleteConfigs(ids: number[]) {
      parseApiEnvelope(await client.delete(`/system/config/${ids.join(',')}`));
    },
    async refreshCache() {
      parseApiEnvelope(await client.delete('/system/config/refreshCache'));
    },
    async exportConfigs(query: SystemConfigQuery = {}) {
      return client.download(`/system/config/export?${toQueryString(query)}`, { method: 'POST' });
    },
  };
}
