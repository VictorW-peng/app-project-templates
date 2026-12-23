import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const frontendRoot = resolve(import.meta.dirname, '..');
const distRoot = join(frontendRoot, 'dist');
const manifest = JSON.parse(readFileSync(join(distRoot, '.vite', 'manifest.json'), 'utf8'));
const entry = Object.values(manifest).find((candidate) => candidate.isEntry === true);
if (!entry?.file) throw new Error('Vite manifest does not contain an application entry.');

const javascriptFiles = readdirSync(join(distRoot, 'assets'))
  .filter((name) => name.endsWith('.js'))
  .map((name) => ({ name, bytes: statSync(join(distRoot, 'assets', name)).size }));
const entryBytes = statSync(join(distRoot, entry.file)).size;
const largest = javascriptFiles.reduce((current, candidate) =>
  candidate.bytes > current.bytes ? candidate : current,
);
const totalBytes = javascriptFiles.reduce((total, file) => total + file.bytes, 0);

const budgets = {
  entryBytes: 250_000,
  largestChunkBytes: 550_000,
  // The admin shell includes lazy-loaded user, role, menu, dept, dict, config and log pages.
  totalBytes: 1_350_000,
};
const failures = [];
if (entryBytes > budgets.entryBytes) failures.push(`entry ${entryBytes} > ${budgets.entryBytes}`);
if (largest.bytes > budgets.largestChunkBytes) {
  failures.push(`largest chunk ${largest.name} ${largest.bytes} > ${budgets.largestChunkBytes}`);
}
if (totalBytes > budgets.totalBytes) failures.push(`total ${totalBytes} > ${budgets.totalBytes}`);
if (failures.length > 0) throw new Error(`Bundle budget exceeded: ${failures.join('; ')}`);

process.stdout.write(
  `Bundle budget passed: entry=${entryBytes}B, largest=${largest.name}:${largest.bytes}B, total=${totalBytes}B.\n`,
);
