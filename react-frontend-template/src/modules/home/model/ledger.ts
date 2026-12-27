import { z } from 'zod';
import { dataResponse, resourceId } from '../../../shared/api/application-response';

export const ledgerResponse = dataResponse(
  z.object({
    items: z.array(z.object({ id: resourceId, title: z.string(), description: z.string() })),
  }),
);
