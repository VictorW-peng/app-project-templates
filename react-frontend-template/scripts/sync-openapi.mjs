import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createClient } from '@hey-api/openapi-ts';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const frontendRoot = resolve(scriptDirectory, '..');
const backendRoot = resolve(frontendRoot, '..', 'backend');
const committedSchema = join(frontendRoot, 'openapi', 'openapi.json');
const committedTypesRoot = join(frontendRoot, 'src', 'generated', 'api');

async function readSchemaSource() {
  const source = process.env.OPENAPI_SOURCE;
  if (source) {
    // Java 路径：Springdoc JSON 文件或地址。
    const isUrl = /^https?:\/\//u.test(source);
    return isUrl
      ? await fetch(source, { signal: AbortSignal.timeout(10_000) }).then((response) => {
          if (!response.ok) throw new Error(`OpenAPI request failed with HTTP ${response.status}.`);
          return response.text();
        })
      : readFileSync(resolve(frontendRoot, source), 'utf8');
  }
  if (existsSync(join(backendRoot, 'pyproject.toml'))) {
    // Python 路径：从真实 Composition Root 导出。
    const schemaPath = join(mkdtempSync(join(tmpdir(), 'frontend-openapi-')), 'openapi.json');
    const exporter = spawnSync(
      'uv',
      ['run', 'python', 'scripts/export_openapi.py', '--output', schemaPath],
      { cwd: backendRoot, encoding: 'utf8' },
    );
    if (exporter.status !== 0) {
      throw new Error(`OpenAPI export failed.\n${exporter.stdout ?? ''}${exporter.stderr ?? ''}`.trim());
    }
    return readFileSync(schemaPath, 'utf8');
  }
  // 无外部来源时以提交的快照为契约事实源；快照由 api:sync 或后端导出流程更新。
  return readFileSync(committedSchema, 'utf8');
}

function normalizeSchema(source) {
  return `${JSON.stringify(JSON.parse(source), null, 2)}\n`;
}

async function buildArtifacts(schemaSource, outputRoot) {
  const schema = JSON.parse(schemaSource);
  const generatedRoot = join(outputRoot, 'generated');
  await createClient({
    input: schema,
    output: { path: generatedRoot, clean: true },
    plugins: ['@hey-api/typescript'],
  });
  return {
    schemaSource,
    generatedFiles: new Map(
      ['index.ts', 'types.gen.ts'].map((name) => [
        name,
        readFileSync(join(generatedRoot, name), 'utf8'),
      ]),
    ),
  };
}

function writeArtifact(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, 'utf8');
}

function assertCurrent(path, expected, label) {
  if (!existsSync(path) || readFileSync(path, 'utf8') !== expected) {
    throw new Error(`${label} is out of date. Run npm run api:sync and commit the result.`);
  }
}

async function main() {
  const checkOnly = process.argv.includes('--check');
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'frontend-openapi-'));
  try {
    const artifacts = await buildArtifacts(normalizeSchema(await readSchemaSource()), temporaryRoot);
    if (checkOnly) {
      assertCurrent(committedSchema, artifacts.schemaSource, 'openapi/openapi.json');
      for (const [name, content] of artifacts.generatedFiles) {
        assertCurrent(join(committedTypesRoot, name), content, `src/generated/api/${name}`);
      }
      process.stdout.write('OpenAPI schema and generated frontend types are current.\n');
      return;
    }

    writeArtifact(committedSchema, artifacts.schemaSource);
    rmSync(committedTypesRoot, { recursive: true, force: true });
    for (const [name, content] of artifacts.generatedFiles) {
      writeArtifact(join(committedTypesRoot, name), content);
    }
    process.stdout.write('Updated openapi/openapi.json and src/generated/api/.\n');
  } finally {
    rmSync(temporaryRoot, { recursive: true, force: true });
  }
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});