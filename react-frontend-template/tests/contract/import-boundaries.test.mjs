import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import ts from 'typescript';

const baseRoots = ['src/base', 'src/shared', 'src/app'];
const modulesRoot = resolve(process.cwd(), 'src/modules');
const registry = resolve(process.cwd(), 'src/app/modules/registry.ts');

function moduleImports(file, source) {
  return ts
    .preProcessFile(source, true, true)
    .importedFiles.map(({ fileName }) => fileName)
    .filter((specifier) => {
      let target;
      if (specifier.startsWith('.')) target = resolve(dirname(file), specifier);
      else if (specifier.startsWith('@/')) target = resolve('src', specifier.slice(2));
      else if (specifier.startsWith('/src/')) target = resolve(specifier.slice(1));
      else return false;
      const path = relative(modulesRoot, target);
      return path !== '..' && !path.startsWith(`..${sep}`);
    });
}

function walk(dir, acc = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, acc);
    else if (/\.(ts|tsx|mjs)$/.test(entry)) acc.push(full);
  }
  return acc;
}

describe('base layer import boundaries', () => {
  it('distinguishes the host registry from business modules by resolved path', () => {
    const file = resolve('src/app/routes/EmbedRoute.tsx');
    const source = `
      import { activeModules } from '../modules/registry';
      import type { ModuleContract } from '../modules/module-contract';
      import '../../modules-extra/example';
      import { HomePage } from '../../modules/home/HomePage';
      import '../../modules/home/home.css';
      export { ErrorPage } from '@/modules/error/ErrorPage';
      import '/src/modules/home/home.css';
      const page = import('../../shared/../modules/home/HomePage');
      // import('/src/modules/skipped')
    `;
    assert.deepEqual(moduleImports(file, source), [
      '../../modules/home/HomePage',
      '../../modules/home/home.css',
      '@/modules/error/ErrorPage',
      '/src/modules/home/home.css',
      '../../shared/../modules/home/HomePage',
    ]);
  });

  it('only allows the registry to import from src/modules (including dynamic imports)', () => {
    const offenders = baseRoots
      .flatMap((root) => walk(resolve(root)))
      .filter((file) => file !== registry)
      .flatMap((file) =>
        moduleImports(file, readFileSync(file, 'utf8')).map(
          (specifier) => `${relative(process.cwd(), file)} -> ${specifier}`,
        ),
      );
    assert.deepEqual(offenders, [], `base files must not import modules: ${offenders.join(', ')}`);
  });
});
