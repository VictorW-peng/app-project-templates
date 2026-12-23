import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { appModules } from '@/app/modules/registry';

describe('module registry', () => {
  it('registers every module directory under src/modules', () => {
    const directories = readdirSync(join(process.cwd(), 'src', 'modules'), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    const registered = appModules.map((module) => module.id).sort();
    expect(registered).toEqual(directories);
  });

  it('keeps module ids unique and paths absolute', () => {
    const ids = appModules.map((module) => module.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const module of appModules) {
      for (const route of module.routes) {
        expect(route.path.startsWith('/')).toBe(true);
      }
    }
  });

  it('declares nav only for routes that exist', () => {
    for (const module of appModules) {
      const paths = new Set(module.routes.map((route) => route.path));
      for (const item of module.nav ?? []) {
        expect(paths.has(item.path), `${module.id} nav ${item.path} must reference a declared route`).toBe(true);
      }
    }
  });
});