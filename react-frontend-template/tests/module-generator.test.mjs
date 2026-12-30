import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

import {
  buildModuleFiles,
  generateModule,
  moduleContractSchema,
} from '../scripts/generate-module.mjs';

const validContract = {
  name: 'device-status',
  title: '设备状态',
  route: '/app/device-status',
  apiPath: '/demo/states',
  goal: '查看设备运行状态。',
  nonGoals: ['不实现后台鉴权'],
  permissions: ['查看权限由基座提供'],
  acceptance: ['页面显示真实接口状态'],
  iframe: true,
  design: {
    direction: '清晰、克制、数据优先的设备运维界面',
    density: 'comfortable',
    contentPriority: ['异常设备', '整体运行状态', '维护操作'],
    targetViewports: ['desktop', 'iframe-compact'],
  },
};

test('module generator requires a complete, explicit feature contract', () => {
  assert.equal(moduleContractSchema.safeParse(validContract).success, true);
  assert.equal(moduleContractSchema.safeParse({ ...validContract, acceptance: [] }).success, false);
  assert.equal(
    moduleContractSchema.safeParse({ ...validContract, name: 'DeviceStatus' }).success,
    false,
  );
});

test('generated README links resolve from the module directory', () => {
  const moduleRoot = join('src', 'modules', validContract.name);
  const readme = buildModuleFiles(validContract).get(join(moduleRoot, 'README.md'));
  const links = [...readme.matchAll(/\]\(([^)]+)\)/g)].map((match) => match[1]);
  for (const file of [
    'agentic-ui-design-system.md',
    'whitebox-component-standard.md',
    'ai-ui-design-brief.md',
  ]) {
    const link = links.find((target) => target.endsWith('/' + file));
    assert.ok(link, file);
    assert.ok(existsSync(resolve(moduleRoot, link)), link);
  }
});

test('module generator selects whitebox layouts and defaults to the data workbench', () => {
  const page = (design) =>
    buildModuleFiles({ ...validContract, design }).get(
      join('src', 'modules', validContract.name, 'DeviceStatusPage.tsx'),
    );
  const { design } = validContract;
  const data = page(design);
  assert.equal(data, page({ ...design, archetype: 'data-workbench' }));
  assert.match(data, /import { PageHeader } from '..\/..\/shared\/blocks'/);
  assert.match(data, /import { Badge, Card } from '..\/..\/shared\/ui'/);
  assert.match(data, /<Card/);
  assert.match(data, /<Badge/);
  assert.doesNotMatch(data, /antd|shared\/components|SplitWorkspace|ArtifactPanel/);

  const copilot = page({ ...design, archetype: 'copilot-workbench', density: 'compact' });
  assert.match(copilot, /<SplitWorkspace/);
  assert.doesNotMatch(copilot, /ArtifactPanel/);
  const canvas = page({ ...design, archetype: 'artifact-canvas', density: 'spacious' });
  assert.match(canvas, /<SplitWorkspace/);
  assert.match(canvas, /<ArtifactPanel/);
  assert.throws(() => page({ ...design, archetype: 'unknown' }), /archetype/);
});

test('module density stays in the contract while layouts inherit global spacing', () => {
  const root = join('src', 'modules', validContract.name);
  for (const [archetype, density] of [
    ['data-workbench', 'comfortable'],
    ['copilot-workbench', 'compact'],
    ['artifact-canvas', 'spacious'],
  ]) {
    const files = buildModuleFiles({
      ...validContract,
      design: { ...validContract.design, archetype, density },
    });
    const contract = files.get(join(root, 'model', 'device-status-contract.ts'));
    const css = files.get(join(root, 'device-status.css'));
    assert.ok(contract.includes(`"density": "${density}"`));
    assert.doesNotMatch(
      files.get(join(root, 'DeviceStatusPage.tsx')),
      /data-density|design\.density/,
    );
    assert.match(css, /gap: var\(--app-layout-container-block\)/);
    assert.doesNotMatch(css, /data-density/);
  }
});

test('module generator creates a compiling safe start without guessed DTO fields', () => {
  const frontendRoot = mkdtempSync(join(tmpdir(), 'frontend-module-generator-'));
  try {
    const files = generateModule(validContract, { frontendRoot });
    const pagePath = join(frontendRoot, 'src', 'modules', 'device-status', 'DeviceStatusPage.tsx');
    const contractPath = join(
      frontendRoot,
      'src',
      'modules',
      'device-status',
      'model',
      'device-status-contract.ts',
    );

    const stylePath = join(frontendRoot, 'src', 'modules', 'device-status', 'device-status.css');

    assert.equal(files.length, 5);
    assert.equal(existsSync(pagePath), true);
    assert.equal(existsSync(stylePath), true);
    assert.match(readFileSync(pagePath, 'utf8'), /SCAFFOLD_TODO/);
    assert.match(readFileSync(pagePath, 'utf8'), /device-status\.css/);
    assert.match(readFileSync(pagePath, 'utf8'), /className="device-status-page"/);
    assert.doesNotMatch(readFileSync(stylePath, 'utf8'), /#[0-9a-f]{3,8}/i);
    assert.match(readFileSync(contractPath, 'utf8'), /"apiPath": "\/demo\/states"/);
    assert.doesNotMatch(readFileSync(contractPath, 'utf8'), /owner|updatedAt|pageSize/);
    assert.throws(() => generateModule(validContract, { frontendRoot }), /Refusing to overwrite/);
  } finally {
    rmSync(frontendRoot, { recursive: true, force: true });
  }
});
