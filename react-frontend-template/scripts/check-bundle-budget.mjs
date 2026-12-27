import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { measureBudget } from './bundle-budget.mjs';

const dist = resolve(import.meta.dirname, '../dist');
const manifest = JSON.parse(readFileSync(join(dist, '.vite', 'manifest.json'), 'utf8'));
const sizes = Object.fromEntries(
  readdirSync(dist, { recursive: true })
    .filter((name) => name.endsWith('.js'))
    .map((name) => [name.replaceAll('\\', '/'), statSync(join(dist, name)).size]),
);
const result = measureBudget(manifest, sizes);
console.log('Bundle measurements (bytes)', JSON.stringify(result));
if (result.failures.length)
  throw new Error('Bundle budget exceeded: ' + result.failures.join('; '));
console.log('Bundle budget passed.');
