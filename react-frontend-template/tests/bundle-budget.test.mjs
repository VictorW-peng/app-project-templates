import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measureBudget } from '../scripts/bundle-budget.mjs';

const agent = 'src/modules/agent/Drawer.tsx';
const view = 'src/modules/agent/components/markdown/MermaidView.tsx';
const diagram = 'node_modules/mermaid/dist/mermaid.core.mjs';
const manifest = {
  entry: { file: 'main.js', isEntry: true, imports: ['ui'], dynamicImports: [agent] },
  ui: { file: 'ui.js' },
  [agent]: { file: 'slot.js', dynamicImports: [view, 'math'] },
  [view]: { file: 'view.js', dynamicImports: [diagram] },
  [diagram]: { file: 'diagram.js', imports: ['ui'], dynamicImports: ['graph'] },
  graph: { file: 'graph.js', imports: ['math'] },
  math: { file: 'math.js', name: 'agent-render-katex' },
};
const sizes = {
  'main.js': 100000,
  'ui.js': 400000,
  'slot.js': 200000,
  'view.js': 5000,
  'diagram.js': 600000,
  'graph.js': 100000,
  'math.js': 250000,
};
test('counts only asynchronous renderer-exclusive files, including each shared math file once', () => {
  const result = measureBudget(manifest, sizes);
  assert.equal(result.initial, 500000);
  assert.equal(result.base.total, 705000);
  assert.equal(result.renderer.total, 950000);
  assert.equal(result.total, 1655000);
  assert.deepEqual(result.failures, []);
});
test('never exempts a renderer in the static graph or reachable from a different entry', () => {
  for (const change of [
    { entry: { ...manifest.entry, imports: [diagram] } },
    { other: { file: 'ui.js', isEntry: true, dynamicImports: [diagram] } },
  ]) {
    const result = measureBudget({ ...manifest, ...change }, sizes);
    assert.equal(result.renderer.total, 0);
    assert.ok(result.failures.some((issue) => issue.includes('550000')));
  }
});
test('rejects both oversized async chunks and an oversized renderer total', () => {
  assert.match(measureBudget(manifest, { ...sizes, 'graph.js': 750001 }).failures.join(), /750000/);
  const graph = structuredClone(manifest);
  const files = { ...sizes };
  for (let i = 0; i < 4; i++) {
    graph[diagram].dynamicImports.push('g' + i);
    graph['g' + i] = { file: 'g' + i + '.js' };
    files['g' + i + '.js'] = 700000;
  }
  assert.match(measureBudget(graph, files).failures.join(), /3700000/);
});
test('KaTeX remains exclusive through the asynchronous formula parser until another page shares it', () => {
  const formula = 'node_modules/micromark-extension-llm-math/index.js';
  const graph = structuredClone(manifest);
  graph[agent].dynamicImports.push(formula);
  graph[formula] = { file: 'formula.js', imports: ['math'] };
  const files = { ...sizes, 'formula.js': 9000 };
  assert.equal(measureBudget(graph, files).renderer.total, 959000);
  graph.entry.dynamicImports.push(formula);
  assert.equal(measureBudget(graph, files).renderer.total, 700000);
});

test('ordinary, unrelated dynamic and unlisted scripts keep the original caps', () => {
  const plain = {
    entry: { file: 'main.js', isEntry: true, dynamicImports: ['graph'] },
    graph: manifest.graph,
    math: manifest.math,
  };
  const result = measureBudget(plain, { ...sizes, 'main.js': 250001 });
  assert.equal(result.renderer.total, 0);
  assert.match(result.failures.join(), /250000/);
  assert.match(result.failures.join(), /550000/);
  assert.match(result.failures.join(), /1300000/);
});

const route = 'src/modules/agent/AgentRoute.tsx';
const home = 'src/modules/agent/AgentHome.tsx';
const conversation = 'src/modules/agent/HomeConversation.tsx';
const formula = 'node_modules/micromark-extension-llm-math/index.js';
const ordinary = 'src/modules/members/MembersPage.tsx';

function sharedGraph() {
  // h2 中两个独立的助手入口静态共用同一个提供方，提供方还反向引用了入口。
  const graph = {
    entry: {
      file: 'main.js',
      isEntry: true,
      imports: ['ui'],
      dynamicImports: [route, home, ordinary],
    },
    ui: { file: 'ui.js' },
    [ordinary]: { file: 'members.js' },
    [route]: { file: 'route.js', imports: ['shared', 'entry'] },
    [home]: { file: 'home.js', dynamicImports: [conversation] },
    [conversation]: { file: 'conversation.js', imports: ['shared'] },
    shared: {
      file: 'anonymous.js',
      imports: ['entry', 'space'],
      dynamicImports: [view, 'math', formula, 'syntax'],
    },
    space: { file: 'space.js' },
    syntax: { file: 'syntax.js' },
    [view]: manifest[view],
    [diagram]: { file: 'diagram.js', imports: ['ui'], dynamicImports: ['math'] },
    [formula]: { file: 'formula.js', imports: ['math', 'space'] },
    math: manifest.math,
  };
  const sizes = {
    'main.js': 37416,
    'ui.js': 338614,
    'members.js': 202000,
    'route.js': 4394,
    'home.js': 200000,
    'conversation.js': 14468,
    'anonymous.js': 176933,
    'space.js': 890,
    'syntax.js': 126612,
    'view.js': 3607,
    'math.js': 259052,
    'formula.js': 6661,
    'diagram.js': 662120,
  };
  return { graph, sizes };
}

test('R17 counts only the designated async renderers of two agent-only static consumers', () => {
  const { graph, sizes } = sharedGraph();
  const result = measureBudget(graph, sizes);
  assert.equal(result.renderer.total, 662120 + 265713);
  assert.equal(result.initial, 37416 + 338614);
  assert.equal(result.base.total, 1104934);
  assert.equal(result.total, 1370647 + 662120);
  assert.deepEqual(result.failures, []);
});

test('R17 a shared static or dynamic non-agent caller keeps the math scripts in base', () => {
  for (const edge of ['imports', 'dynamicImports']) {
    const { graph, sizes } = sharedGraph();
    graph[ordinary][edge] = ['bridge'];
    graph.bridge = { file: 'bridge.js', imports: ['shared'] };
    sizes['bridge.js'] = 1000;
    const result = measureBudget(graph, sizes);
    assert.ok(result.base.total >= result.total - 662120);
    assert.match(result.failures.join(), /1300000/);
  }
});

test('R17 a static entry path or another entry importing the provider cannot exempt math', () => {
  for (const root of ['entry', 'other']) {
    const { graph, sizes } = sharedGraph();
    graph[root] = { ...graph.entry, imports: ['shared', 'ui'] };
    const result = measureBudget(graph, sizes);
    assert.ok(result.base.total >= result.total - 662120);
    assert.match(result.failures.join(), /1300000/);
  }
});

test('R17 static or ordinary renderer consumers keep their files under the original caps', () => {
  for (const consumer of ['entry', ordinary, 'shared']) {
    const { graph, sizes } = sharedGraph();
    graph[consumer].imports = [...(graph[consumer].imports ?? []), formula, diagram];
    const result = measureBudget(graph, sizes);
    assert.equal(result.renderer.total, 0);
    assert.match(result.failures.join(), /550000/);
  }
});

test('R17 a normal page dynamically using the same agent view still owns its renderer', () => {
  const { graph, sizes } = sharedGraph();
  graph[ordinary].dynamicImports = [view];
  const result = measureBudget(graph, sizes);
  assert.equal(result.renderer.total, 6661);
  assert.match(result.failures.join(), /550000/);
});

test('R17 the chunk name alone is insufficient evidence of a renderer', () => {
  const { graph, sizes } = sharedGraph();
  graph[route].dynamicImports = ['pretender'];
  graph.pretender = { file: 'ordinary.js', name: 'agent-render-katex' };
  sizes['ordinary.js'] = 550001;
  const result = measureBudget(graph, sizes);
  assert.match(result.failures.join(), /ordinary.js.*550000/);
});
