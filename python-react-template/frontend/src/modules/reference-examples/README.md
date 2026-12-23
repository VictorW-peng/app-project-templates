# 前端业务参考样例索引

本模块只在 Vite `local` 开发环境注册 `/app/reference-examples` 路由。它用于帮助开发人员
和代码 Agent 查找当前脚手架认可的实现方式，不代表真实业务数据或后端接口。
业务功能开发还必须遵循
[`AI 业务功能开发标准`](../../../../../standards/frontend/ai-feature-development-standard.md) 和
[`AI UI 设计与样式工程标准`](../../../../../standards/frontend/ai-ui-design-engineering-standard.md)。

## 1. 按任务选择样例

| 开发任务                        | 参考入口                                           |
| ------------------------------- | -------------------------------------------------- |
| 列表、搜索、筛选和分页          | `components/ReferenceCrudExample.tsx`              |
| 新增、编辑和脏数据关闭确认      | `components/ReferenceItemFormDrawer.tsx`           |
| TanStack Query 查询和缓存失效   | `hooks/use-reference-items.ts`                     |
| runtime API 适配和 Zod 边界校验 | `api/reference-items-api.ts`                       |
| 统一 HTTP、网络和业务错误文案   | `../../shared/api/api-error.ts`                    |
| 真实 FastAPI、OpenAPI 和乐观锁  | `components/RuntimeStateContractExample.tsx`       |
| 后端 CRUD adapter               | `api/runtime-states-api.ts`                        |
| 平台权限                        | `../../platform/permissions/permission-runtime.ts` |
| 加载、空数据、错误和无权限      | `components/ReferenceFeedbackExamples.tsx`         |
| 文件格式、大小校验和回显        | `components/ReferenceUploadExample.tsx`            |
| 长时间 AI 任务进度和取消        | `components/ReferenceAsyncTaskExample.tsx`         |

## 2. 复制规则

1. 先参考最接近样例的交互和状态覆盖；视觉方向由当前业务设计简报决定，不机械复制样例样式。
2. 真实业务使用 `createReferenceItemsHttpApi` 展示的模式接入 `runtime.apiClient`，不要在页面
   中直接调用 `fetch`。
3. API 返回值在模块边界使用 Zod 校验；错误信息转换为用户可理解的中文文案。
4. 保留加载、空数据、错误、无权限和危险操作确认状态。
5. 为 Query Hook、表单行为和主流程补齐 Vitest、MSW 与必要的 Playwright 测试。
6. 使用 `npm run antd:lint` 检查 Ant Design 废弃 API 和常见错误。
7. 从 `src/generated/api/` 读取真实后端类型；契约变化时运行 `npm run api:sync`。
8. 新模块先通过 `npm run generate:module` 固化目标、API、权限与验收条件。
9. 样式使用模块作用域类名和 `--app-*` Token，并通过 `npm run lint:styles`。

模块中的内存 API 只用于让参考页面无需后端即可运行。正式业务不得把演示数据或
`/reference-items` 示例地址当成真实业务契约。
