import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();

describe('project scaffold shape', () => {
  it('creates frontend project files at the repository root', () => {
    for (const path of [
      'package.json',
      'src',
      'public',
      'tests',
      'tsconfig.json',
      'vite.config.ts',
      'vitest.config.ts',
      'playwright.config.ts',
      'eslint.config.mjs',
      'service.sh',
      'service.ps1',
      'scripts/linux/project.sh',
      'scripts/linux/service.sh',
      'scripts/windows/common.ps1',
      'scripts/windows/project.ps1',
      'scripts/windows/tests/control.tests.ps1',
      'Dockerfile',
      '.dockerignore',
      'compose.yaml',
      'deploy/nginx/site.conf.template',
      'deploy/nginx/start.sh',
      '.prettierrc.json',
      '.gitignore',
    ]) {
      assert.ok(existsSync(join(root, path)), `expected ${path} to exist`);
    }
  });

  it('provides current contributor guidance and environment templates', () => {
    for (const path of [
      'AGENTS.md',
      'README.md',
      'runtime-config/runtime-config.local.json',
      'runtime-config/runtime-config.production.json',
      'public/integration/manifest.json',
    ]) {
      assert.ok(existsSync(join(root, path)), `expected ${path} to exist`);
    }
  });

  it('supports explicit cache selection or an application-local npm cache', () => {
    const installScript = readFileSync(join(root, 'scripts/linux/project.sh'), 'utf8');

    assert.match(installScript, /NPM_CACHE_DIR/);
    assert.match(installScript, /\$RUNTIME\/npm-cache/);
    assert.match(installScript, /npm ci/);
    assert.match(installScript, /--prefer-offline/);
    assert.doesNotMatch(installScript, /registry\s*=/);
  });

  it('retires individual commands and external publication settings', () => {
    for (const action of ['build', 'clean', 'install', 'publish', 'restart', 'start', 'stop', 'verify']) {
      assert.equal(existsSync(join(root, action + '.sh')), false);
      assert.equal(existsSync(join(root, 'windows', action + '.ps1')), false);
    }
    assert.doesNotMatch(readFileSync(join(root, 'scripts/release.py'), 'utf8'), /"build\.env"/);
  });

  it('builds from source and keeps Node and host settings out of the runtime layer', () => {
    const dockerfile = readFileSync(join(root, 'Dockerfile'), 'utf8');
    const [build, runtime] = dockerfile.split('FROM nginx:');
    assert.match(build, /FROM sources AS development[\s\S]*USER 10001:10001[\s\S]*FROM sources AS build/);
    assert.match(build, /chown -R 10001:10001 node_modules\/\.vite node_modules\/\.vite-temp/);
    const dev = build.split('FROM sources AS development')[1].split('FROM sources AS build')[0];
    assert.doesNotMatch(dev, /PUBLIC_PATH/);
    assert.match(dev, /CMD node scripts\/check-dev.mjs --health/);
    assert.match(build, /COPY package.json package-lock.json \.npmrc/);
    assert.match(build, /npm ci[\s\S]+npm run build/);
    assert.match(runtime, /COPY --from=build \/app\/dist/);
    assert.doesNotMatch(runtime, /node_modules|npm ci|\.env\./);
    assert.match(runtime, /HEALTHCHECK/);
    const context = readFileSync(join(root, '.dockerignore'), 'utf8');
    assert.match(context, /^\*\*\r?\n/);
    assert.doesNotMatch(context, /^!(?:\.env(?:$|\.private|\.\*)|dist|node_modules)/m);
  });

  it('includes the production budget and Nginx inputs in the context and correct image stages', () => {
    const [build, runtime] = readFileSync('Dockerfile', 'utf8').split('FROM nginx:');
    const context = readFileSync('.dockerignore', 'utf8').split(/\r?\n/);
    const [beforeBuild, afterBuild] = build.split('APP_ENV=production npm run build');
    assert.match(afterBuild, /&& rm -rf dist\/\.vite/);

    function checkInputs(stage, destination, files) {
      const copies = stage
        .split(/\r?\n/)
        .filter((line) => line.startsWith('COPY ') && line.endsWith(' ' + destination))
        .flatMap((line) => line.split(/\s+/).slice(1, -1));
      for (const file of files) {
        assert.ok(existsSync(file), `Missing source: ${file}`);
        assert.ok(copies.includes(file), `Missing COPY to ${destination}: ${file}`);
        assert.ok(context.includes('!' + file), `Missing .dockerignore exception: ${file}`);
      }
    }

    checkInputs(beforeBuild, './', [
      'package.json',
      'package-lock.json',
      '.npmrc',
      'tsconfig.json',
      'tsconfig.build.json',
      'vite.config.ts',
      'index.html',
      'startup.json',
    ]);
    checkInputs(beforeBuild, 'scripts/', [
      'scripts/check-bundle-budget.mjs',
      'scripts/bundle-budget.mjs',
    ]);
    checkInputs(beforeBuild, 'runtime-config/', ['runtime-config/runtime-config.local.json', 'runtime-config/runtime-config.production.json']);
    for (const dir of ['src/', 'public/']) {
      checkInputs(beforeBuild, dir, [dir]);
      assert.ok(context.includes('!' + dir + '**'));
    }
    checkInputs(runtime, 'deploy/nginx/', [
      'deploy/nginx/start.sh',
      'deploy/nginx/site.conf.template',
    ]);
  });
});
