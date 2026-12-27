import type { ExampleResponse } from '../../../generated/api';
import type { HttpClient } from '../../../shared/api/http-client';
import { ledgerResponse } from '../model/ledger';

export async function getLedger(client: HttpClient, signal: AbortSignal) {
  const body = await client.get<ExampleResponse>('/business/example', { signal });
  return ledgerResponse.parse(body).data.items;
}
