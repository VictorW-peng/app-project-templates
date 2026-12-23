import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

import { buildModuleFiles, generateModule, moduleContractSchema } from '../scripts/generate-module.mjs';

const validContract = {
  name: 'device-status',
  title: '设备状态',
  route: '/app/device-status',
  apiPath: '/demo/states',
  goal: '查看设备运行状态。',
  nonGoals: ['不实现后台鉴权'],
  permissions: ['查看权限由平台提供'],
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

test('generated README points to the adopted design brief from its module directory', () => {
  const moduleRoot = join('src', 'modules', validContract.name);
  const readme = buildModuleFiles(validContract).get(join(moduleRoot, 'README.md'));
  const link = readme.match(/\[设计简报\]\(([^)]+)\)/)?.[1];
  assert.ok(link);
  assert.equal(existsSync(resolve(moduleRoot, link)), true);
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
    assert.match(readFileSync(stylePath, 'utf8'), /var\(--app-space-/);
    assert.doesNotMatch(readFileSync(stylePath, 'utf8'), /#[0-9a-f]{3,8}/i);
    assert.match(readFileSync(contractPath, 'utf8'), /"apiPath": "\/demo\/states"/);
    assert.match(readFileSync(contractPath, 'utf8'), /"density": "comfortable"/);
    assert.doesNotMatch(readFileSync(contractPath, 'utf8'), /owner|updatedAt|pageSize/);
    assert.throws(() => generateModule(validContract, { frontendRoot }), /Refusing to overwrite/);
  } finally {
    rmSync(frontendRoot, { recursive: true, force: true });
  }
});
