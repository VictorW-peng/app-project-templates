import { z } from 'zod';

import type { HttpClient } from '../../../shared/api/http-client';
import { parseApiEnvelope, parseApiRows, toQueryString } from '../../../shared/api/platform-client';

const operationLogSchema = z.object({
  operId: z.number(),
  title: z.string(),
  businessType: z.number(),
  method: z.string(),
  requestMethod: z.string(),
  operatorType: z.number(),
  operName: z.string(),
  deptName: z.string().nullable().optional(),
  operUrl: z.string(),
  operIp: z.string(),
  operLocation: z.string().nullable().optional(),
  operParam: z.string().nullable().optional(),
  jsonResult: z.string().nullable().optional(),
  status: z.number(),
  errorMsg: z.string().nullable().optional(),
  operTime: z.string().nullable().optional(),
  costTime: z.number().nullable().optional(),
}).passthrough();

const loginLogSchema = z.object({
  infoId: z.number(),
  userName: z.string(),
  ipaddr: z.string(),
  loginLocation: z.string().nullable().optional(),
  browser: z.string().nullable().optional(),
  os: z.string().nullable().optional(),
  status: z.string(),
  msg: z.string().nullable().optional(),
  loginTime: z.string().nullable().optional(),
}).passthrough();

export type OperationLog = z.infer<typeof operationLogSchema>;
export type LoginLog = z.infer<typeof loginLogSchema>;

export function createLogApi(client: HttpClient) {
  return {
    async listOperations(query: Record<string, unknown> = {}) {
      return parseApiRows(
        await client.get(`/monitor/operlog/list?${toQueryString(query)}`),
        operationLogSchema,
      );
    },
    async deleteOperations(ids: number[]) {
      parseApiEnvelope(await client.delete(`/monitor/operlog/${ids.join(',')}`));
    },
    async cleanOperations() {
      parseApiEnvelope(await client.delete('/monitor/operlog/clean'));
    },
    async exportOperations(query: Record<string, unknown> = {}) {
      return client.download(`/monitor/operlog/export?${toQueryString(query)}`, { method: 'POST' });
    },
    async listLogins(query: Record<string, unknown> = {}) {
      return parseApiRows(
        await client.get(`/monitor/logininfor/list?${toQueryString(query)}`),
        loginLogSchema,
      );
    },
    async deleteLogins(ids: number[]) {
      parseApiEnvelope(await client.delete(`/monitor/logininfor/${ids.join(',')}`));
    },
    async cleanLogins() {
      parseApiEnvelope(await client.delete('/monitor/logininfor/clean'));
    },
    async unlockUser(userName: string) {
      parseApiEnvelope(await client.get(`/monitor/logininfor/unlock/${encodeURIComponent(userName)}`));
    },
    async exportLogins(query: Record<string, unknown> = {}) {
      return client.download(`/monitor/logininfor/export?${toQueryString(query)}`, { method: 'POST' });
    },
  };
}
