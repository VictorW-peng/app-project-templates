const formula = 'node_modules/micromark-extension-llm-math/index.js';
const view = 'src/modules/agent/components/markdown/MermaidView.tsx';
const diagram = 'node_modules/mermaid/dist/mermaid.core.mjs';

function reachable(manifest, roots, followDynamic) {
  const seen = new Set();
  function visit(key) {
    if (seen.has(key)) return;
    const chunk = manifest[key];
    if (!chunk) throw new Error('Missing Vite manifest dependency: ' + key);
    seen.add(key);
    for (const dep of chunk.imports ?? []) visit(dep);
    for (const dep of chunk.dynamicImports ?? []) {
      if (followDynamic(key, dep)) visit(dep);
    }
  }
  roots.forEach(visit);
  return seen;
}

function group(files) {
  return {
    total: files.reduce((sum, [, bytes]) => sum + bytes, 0),
    largest: files.reduce((max, [file, bytes]) => (bytes > max.bytes ? { file, bytes } : max), {
      file: '',
      bytes: 0,
    }),
  };
}

export function measureBudget(manifest, sizes) {
  const entries = Object.keys(manifest).filter((key) => manifest[key].isEntry);
  if (!entries.length) throw new Error('Vite manifest does not contain an application entry.');
  const initial = reachable(manifest, entries, () => false);
  const files = (keys) => new Set([...keys].map((key) => manifest[key].file));
  // 同一块可能被多个页面静态引入。按所有动态入口分别追溯静态依赖，排除首屏和普通页面能用到的文件。
  const agentRoots = [];
  const ordinaryRoots = [...entries];
  const isAgent = (key) => key.startsWith('src/modules/agent/');
  for (const chunk of Object.values(manifest)) {
    for (const key of chunk.dynamicImports ?? []) {
      if (isAgent(key)) agentRoots.push(key);
      else ordinaryRoots.push(key);
    }
  }
  const agentSources = reachable(manifest, agentRoots, () => false);
  // 根入口按需挂载助手，但普通异步页面直接共用助手视图时，该视图仍有非助手来源。
  const ordinaryFiles = files(
    reachable(manifest, ordinaryRoots, (from, to) => !initial.has(from) || !isAgent(to)),
  );
  // KaTeX 是手工拆出的共享块。还必须有指定公式或图表依赖引用它，仅匹配块名不足以单列。
  const dependencies = reachable(
    manifest,
    [formula, diagram].filter((key) => manifest[key]),
    () => true,
  );
  // 只切断助手独占来源到指定渲染器的异步边。其他入口或普通页仍可达的文件一律归基础。
  const roots = new Set();
  const base = reachable(manifest, entries, (from, to) => {
    if (!agentSources.has(from) || ordinaryFiles.has(manifest[from].file)) return true;
    if (
      (from === view && to === diagram) ||
      to === formula ||
      (manifest[to]?.name === 'agent-render-katex' && dependencies.has(to))
    ) {
      roots.add(to);
      return false;
    }
    return true;
  });
  const staticFiles = files(initial);
  const baseFiles = files(base);
  const exclusive = files(reachable(manifest, roots, () => true));
  for (const file of baseFiles) exclusive.delete(file);
  const all = Object.entries(sizes);
  const baseStats = group(all.filter(([file]) => !exclusive.has(file)));
  const renderer = group(all.filter(([file]) => exclusive.has(file)));
  const failures = [];
  const entry = Math.max(
    ...entries.map((key) => {
      const file = manifest[key].file;
      if (!Object.hasOwn(sizes, file)) throw new Error('Missing entry script: ' + file);
      return sizes[file];
    }),
  );
  if (entry > 250_000) failures.push('entry ' + entry + ' > 250000');
  function check(name, stats, maxChunk, maxTotal) {
    if (stats.largest.bytes > maxChunk)
      failures.push(
        name +
          ' largest chunk ' +
          stats.largest.file +
          ' ' +
          stats.largest.bytes +
          ' > ' +
          maxChunk,
      );
    if (stats.total > maxTotal) failures.push(name + ' total ' + stats.total + ' > ' + maxTotal);
  }
  check('base', baseStats, 550_000, 1_300_000);
  check('renderer', renderer, 750_000, 3_700_000);
  return {
    entry,
    initial: group(all.filter(([file]) => staticFiles.has(file))).total,
    base: baseStats,
    renderer,
    total: baseStats.total + renderer.total,
    failures,
  };
}
