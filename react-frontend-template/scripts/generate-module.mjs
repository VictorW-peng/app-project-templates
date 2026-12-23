import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { z } from 'zod';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const defaultFrontendRoot = resolve(scriptDirectory, '..');

export const moduleContractSchema = z.strictObject({
  name: z.string().regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/, 'name must use lower kebab-case'),
  title: z.string().trim().min(1),
  route: z.string().regex(/^\/app(?:\/[a-z0-9-]+)+$/, 'route must start with /app/'),
  apiPath: z.string().regex(/^\/[A-Za-z0-9/_{}-]+$/, 'apiPath must be an absolute API path'),
  goal: z.string().trim().min(1),
  nonGoals: z.array(z.string().trim().min(1)).min(1),
  permissions: z.array(z.string().trim().min(1)).min(1),
  acceptance: z.array(z.string().trim().min(1)).min(1),
  iframe: z.boolean(),
  design: z.strictObject({
    direction: z.string().trim().min(1),
    density: z.enum(['compact', 'comfortable', 'spacious']),
    contentPriority: z.array(z.string().trim().min(1)).min(1),
    targetViewports: z.array(z.enum(['desktop', 'iframe', 'iframe-compact', 'mobile'])).min(1),
  }),
});

export function readModuleContract(contractPath) {
  const source = JSON.parse(readFileSync(resolve(contractPath), 'utf8'));
  return moduleContractSchema.parse(source);
}

export function buildModuleFiles(contractInput) {
  const contract = moduleContractSchema.parse(contractInput);
  const pascalName = contract.name
    .split('-')
    .map((part) => `${part[0].toUpperCase()}${part.slice(1)}`)
    .join('');
  const camelName = `${pascalName[0].toLowerCase()}${pascalName.slice(1)}`;
  const contractIdentifier = `${camelName}Contract`;
  const pageName = `${pascalName}Page`;
  const moduleRoot = join('src', 'modules', contract.name);

  return new Map([
    [
      join(moduleRoot, 'model', `${contract.name}-contract.ts`),
      `export const ${contractIdentifier} = ${JSON.stringify(contract, null, 2)} as const;\n`,
    ],
    [
      join(moduleRoot, `${pageName}.tsx`),
      `import { Alert } from 'antd';\n\nimport { PageHeader } from '../../shared/components/page-header/PageHeader';\nimport { ${contractIdentifier} } from './model/${contract.name}-contract';\nimport './${contract.name}.css';\n\nexport function ${pageName}() {\n  return (\n    <section className=\"${contract.name}-page\" data-density={${contractIdentifier}.design.density}>\n      <PageHeader title={${contractIdentifier}.title} description={${contractIdentifier}.goal} />\n      <div className=\"${contract.name}-page__content\">\n        {/* SCAFFOLD_TODO: replace this guard with tested business behavior before delivery. */}\n        <Alert\n          showIcon\n          type=\"warning\"\n          title=\"业务契约已建立，功能实现尚未完成\"\n          description=\"根据模块 README、设计简报和 OpenAPI 类型实现真实数据、权限、错误与页面状态。\"\n        />\n      </div>\n    </section>\n  );\n}\n`,
    ],
    [
      join(moduleRoot, `${contract.name}.css`),
      `.${contract.name}-page {\n  display: grid;\n  min-width: 0;\n  gap: var(--app-space-5);\n}\n\n.${contract.name}-page[data-density='compact'] {\n  gap: var(--app-space-3);\n}\n\n.${contract.name}-page[data-density='spacious'] {\n  gap: var(--app-space-8);\n}\n\n.${contract.name}-page__content {\n  min-width: 0;\n}\n\n@media (width <= 767px) {\n  .${contract.name}-page {\n    gap: var(--app-space-4);\n  }\n}\n`,
    ],
    [join(moduleRoot, 'README.md'), renderModuleReadme(contract, pageName)],
    [
      join('tests', 'unit', `${contract.name}-module.test.tsx`),
      `import { render, screen } from '@testing-library/react';\nimport { describe, expect, it } from 'vitest';\n\nimport { ${pageName} } from '../../src/modules/${contract.name}/${pageName}';\n\ndescribe('${contract.name} module', () => {\n  it('renders the agreed module title', () => {\n    render(<${pageName} />);\n\n    expect(screen.getByRole('heading', { name: ${JSON.stringify(contract.title)} })).toBeTruthy();\n  });\n});\n`,
    ],
  ]);
}

export function generateModule(contractInput, options = {}) {
  const frontendRoot = resolve(options.frontendRoot ?? defaultFrontendRoot);
  const files = buildModuleFiles(contractInput);
  const absoluteFiles = [...files.keys()].map((path) => resolve(frontendRoot, path));

  const existing = absoluteFiles.filter(existsSync);
  if (existing.length > 0) {
    throw new Error(`Refusing to overwrite existing files:\n${existing.join('\n')}`);
  }

  if (!options.dryRun) {
    for (const [path, content] of files) {
      const target = resolve(frontendRoot, path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, content, 'utf8');
    }
  }

  return absoluteFiles;
}

function renderModuleReadme(contract, pageName) {
  const bullets = (values) => values.map((value) => `- ${value}`).join('\n');
  const standardsPrefix = existsSync(resolve(defaultFrontendRoot, '../standards/README.md'))
    ? '../../../../standards'
    : '../../../../../standards';

  return `# ${contract.title}\n\n本模块由契约驱动生成器创建。生成结果只是安全起点，不是已完成的业务功能。\n\n## 1. 已确认契约\n\n- 模块：\`${contract.name}\`\n- 页面组件：\`${pageName}\`\n- 路由：\`${contract.route}\`\n- API：\`${contract.apiPath}\`\n- iframe：${contract.iframe ? '需要' : '不需要'}\n- 业务目标：${contract.goal}\n\n## 2. 不做范围\n\n${bullets(contract.nonGoals)}\n\n## 3. 权限\n\n${bullets(contract.permissions)}\n\n## 4. 设计契约\n\n- 视觉方向：${contract.design.direction}\n- 信息密度：\`${contract.design.density}\`\n- 内容优先级：${contract.design.contentPriority.join(' → ')}\n- 目标视口：${contract.design.targetViewports.map((value) => `\`${value}\``).join('、')}\n\n实现样式前填写 [设计简报](${standardsPrefix}/templates/frontend/ai-ui-design-brief.md)，使用通用语义 Token；只有模块确实需要独立视觉语言时才增加 \`${contract.name}.tokens.css\`。\n\n## 5. 验收条件\n\n${bullets(contract.acceptance)}\n\n## 6. 完成要求\n\n1. 从 \`src/generated/api/types.gen.ts\` 选择真实 OpenAPI 类型，不猜接口字段。\n2. 按业务需要新增 \`api/\`、\`hooks/\`、\`model/\` 和组件，不创建空目录。\n3. 使用统一 \`ApiError\`，覆盖加载、空数据、失败、权限和成功状态。\n4. 样式使用模块作用域类名和 \`--app-*\` Token，不使用内联样式或散落颜色值。\n5. 删除页面中的 \`SCAFFOLD_TODO\`，补齐行为测试并注册路由。\n`;
}

function parseCliArguments(arguments_) {
  const contractIndex = arguments_.indexOf('--contract');
  const contractPath = contractIndex >= 0 ? arguments_[contractIndex + 1] : undefined;
  if (!contractPath) {
    throw new Error('Usage: npm run generate:module -- --contract <contract.json> [--dry-run]');
  }
  return { contractPath, dryRun: arguments_.includes('--dry-run') };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const { contractPath, dryRun } = parseCliArguments(process.argv.slice(2));
    const files = generateModule(readModuleContract(contractPath), { dryRun });
    process.stdout.write(`${dryRun ? 'Would create' : 'Created'}:\n${files.join('\n')}\n`);
    process.stdout.write(
      'Next: implement the contract, remove SCAFFOLD_TODO, register the route, and run npm run check.\n',
    );
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
