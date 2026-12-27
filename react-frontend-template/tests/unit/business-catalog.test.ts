import { expect, it } from 'vitest';
import { permissionCatalog, validSelection } from '@/modules/roles/model/role';

const entry = { code: 'business:agent:use', label: '使用助手' };
it('rejects ambiguous grants and non-business permissions in the catalog or a selection', () => {
  for (const code of [
    'system:role:list',
    '*:*:*',
    'business:*:use',
    'business:x',
    'business:a:b:c',
  ]) {
    expect(permissionCatalog.safeParse([entry, { code, label: 'invalid' }]).success).toBe(false);
  }
  expect(permissionCatalog.safeParse([entry, entry]).success).toBe(false);
  expect(validSelection([entry.code], [entry])).toBe(true);
  expect(validSelection([], [entry])).toBe(true);
  expect(validSelection([entry.code, entry.code], [entry])).toBe(false);
  expect(validSelection([entry.code], [])).toBe(false);
  expect(validSelection(['system:role:list'], [entry])).toBe(false);
});
