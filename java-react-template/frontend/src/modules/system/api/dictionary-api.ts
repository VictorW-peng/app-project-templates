import { z } from 'zod';

import type { HttpClient } from '../../../shared/api/http-client';
import { parseApiData, parseApiEnvelope, parseApiRows, toQueryString } from '../../../shared/api/platform-client';

const dictTypeSchema = z.object({
  dictId: z.number(),
  dictName: z.string(),
  dictType: z.string(),
  status: z.string(),
  createTime: z.string().nullable().optional(),
  remark: z.string().nullable().optional(),
}).passthrough();

const dictDataSchema = z.object({
  dictCode: z.number(),
  dictSort: z.number(),
  dictLabel: z.string(),
  dictValue: z.string(),
  dictType: z.string(),
  cssClass: z.string().nullable().optional(),
  listClass: z.string().nullable().optional(),
  isDefault: z.string(),
  status: z.string(),
  createTime: z.string().nullable().optional(),
  remark: z.string().nullable().optional(),
}).passthrough();

export type DictionaryType = z.infer<typeof dictTypeSchema>;
export type DictionaryData = z.infer<typeof dictDataSchema>;
export type DictionaryTypeDraft = { dictName: string; dictType: string; status: string; remark?: string };
export type DictionaryDataDraft = {
  dictSort: number;
  dictLabel: string;
  dictValue: string;
  dictType: string;
  cssClass?: string;
  listClass?: string;
  isDefault: string;
  status: string;
  remark?: string;
};

export function createDictionaryApi(client: HttpClient) {
  return {
    async listTypes(query: Record<string, unknown> = {}) {
      return parseApiRows(
        await client.get(`/system/dict/type/list?${toQueryString(query)}`),
        dictTypeSchema,
      );
    },
    async getType(dictId: number) {
      return parseApiData(await client.get(`/system/dict/type/${dictId}`), dictTypeSchema);
    },
    async createType(body: DictionaryTypeDraft) {
      parseApiEnvelope(await client.post('/system/dict/type', body));
    },
    async updateType(body: Partial<DictionaryType> & { dictId: number }) {
      parseApiEnvelope(await client.put('/system/dict/type', body));
    },
    async deleteTypes(ids: number[]) {
      parseApiEnvelope(await client.delete(`/system/dict/type/${ids.join(',')}`));
    },
    async refreshCache() {
      parseApiEnvelope(await client.delete('/system/dict/type/refreshCache'));
    },
    async exportTypes(query: Record<string, unknown> = {}) {
      return client.download(`/system/dict/type/export?${toQueryString(query)}`, { method: 'POST' });
    },
    async listTypeOptions() {
      return parseApiData(await client.get('/system/dict/type/optionselect'), z.array(dictTypeSchema));
    },
    async listData(query: Record<string, unknown> = {}) {
      return parseApiRows(
        await client.get(`/system/dict/data/list?${toQueryString(query)}`),
        dictDataSchema,
      );
    },
    async getData(dictCode: number) {
      return parseApiData(await client.get(`/system/dict/data/${dictCode}`), dictDataSchema);
    },
    async createData(body: DictionaryDataDraft) {
      parseApiEnvelope(await client.post('/system/dict/data', body));
    },
    async updateData(body: Partial<DictionaryData> & { dictCode: number }) {
      parseApiEnvelope(await client.put('/system/dict/data', body));
    },
    async deleteData(ids: number[]) {
      parseApiEnvelope(await client.delete(`/system/dict/data/${ids.join(',')}`));
    },
    async exportData(query: Record<string, unknown> = {}) {
      return client.download(`/system/dict/data/export?${toQueryString(query)}`, { method: 'POST' });
    },
  };
}
