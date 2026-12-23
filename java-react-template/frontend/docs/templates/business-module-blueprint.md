# 业务模块端到端蓝图

本文件是给开发人员和代码 Agent 复制思路的蓝图，不是生成物。正式业务先填写
`java-react-template/frontend/scripts/module-contract.example.json`，再运行 `npm run generate:module`。

## 推荐目录

```text
src/modules/<feature>/
  api/
    <feature>-api.ts        # runtime.apiClient adapter，Zod 校验响应
  components/
    <Feature>FormDrawer.tsx # 新增、编辑、脏数据关闭确认
    <Feature>DetailDrawer.tsx
  hooks/
    use-<feature>.ts        # Query Key、查询、变更、缓存失效
  model/
    <feature>.ts            # 类型、schema、枚举标签、纯函数
  <Feature>Page.tsx         # 页面编排、权限、状态、主操作
```

## 开发顺序

1. 填写功能目标、非目标、路由、权限码、API 字段、页面状态和验收条件。
2. 从 OpenAPI 同步真实类型，API adapter 只做参数编码、Zod 校验和错误转换。
3. 在 hooks 中定义稳定 Query Key，变更成功后只失效受影响查询。
4. 页面先处理加载、空数据、失败、无权限和只读，再实现成功路径。
5. 表单覆盖字段校验、提交中、防重复提交和未保存关闭确认。
6. 危险操作使用 `Popconfirm` 或 `Modal` 二次确认，并保留失败后的页面状态。
7. 测试覆盖 API schema、查询交互、权限、失败文案和关键表单行为。

## 权限码示例

```text
business:<resource>:list
business:<resource>:query
business:<resource>:add
business:<resource>:edit
business:<resource>:remove
business:<resource>:export
```

菜单、按钮、前端 `PermissionRuntime` 和后端 `@PreAuthorize` 必须使用同一个权限码。

## 交付检查

- 未把样例字段、样例接口地址或样例权限码当成真实需求。
- 页面没有直接使用 `fetch`、`axios`、`localStorage`、`sessionStorage` 或原生确认框。
- 样式使用模块类名和 `--app-*` Token。
- `npm run api:check && npm run antd:lint && npm run lint && npm run lint:styles && npm test && npm run build` 通过。
