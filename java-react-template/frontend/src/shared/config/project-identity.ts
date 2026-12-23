import { z } from 'zod';

import project from '../../../project.json' with { type: 'json' };

export const projectIdentity = z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/),
  name: z.string().trim().min(1).max(100),
}).strict().parse(project);
