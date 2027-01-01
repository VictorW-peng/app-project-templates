# 前端业务工程与重控件参考样例索引

`devOnly` 示例在 `import.meta.env.DEV` 为真时注册 `/app/reference-examples`。`service.sh` 和 `service.ps1` 的 `local`、`test` 都使用 Vite 开发服务器，生产构建剔除该模块。页面骨架（A/B/C/D）、
轻量原语与 Agentic 积木请优先对照 `/app/design-system` 与 `src/shared/ui` +
`src/shared/blocks`，图标统一使用 `lucide-react`；本目录各样例重点供查阅
`runtime.apiClient`、TanStack Query、Zod 校验、乐观锁及 Ant Design 复杂表单/表格/抽屉/
上传的数据流与状态覆盖模式，不代表真实业务数据或后端接口。

业务功能开发还必须遵循：
- [`AI 业务功能开发标准`](../../../docs/standards/frontend/ai-feature-development-standard.md)
- [`AI UI 设计与样式工程标准`](../../../docs/standards/frontend/ai-ui-design-engineering-standard.md)
- [`Agentic UI 设计系统规范`](../../../docs/standards/ui/agentic-ui-design-system.md)
- [`白盒组件与双轨道工程标准`](../../../docs/standards/frontend/whitebox-component-standard.md)

## 1. 按任务选择样例

| 开发任务                        | 参考入口                                           |
| ------------------------------- | -------------------------------------------------- |
| 列表、搜索、筛选和分页          | `components/ReferenceCrudExample.tsx`              |
| 复杂业务流程、批量操作和详情页  | `components/ReferenceBusinessWorkflowExample.tsx`  |
| 主表明细、字段联动和复杂表单    | `components/ReferenceComplexFormExample.tsx`       |
| 权限码、后端错误码和前端表现    | `components/ReferencePermissionErrorMatrix.tsx`    |
| 新增、编辑和脏数据关闭确认      | `components/ReferenceItemFormDrawer.tsx`           |
| TanStack Query 查询和缓存失效   | `hooks/use-reference-items.ts`                     |
| runtime API 适配和 Zod 边界校验 | `api/reference-items-api.ts`                       |
| 统一 HTTP、网络和业务错误文案   | `../../shared/api/api-error.ts`                    |
| 后端真实契约与分页/乐观锁      | `components/RuntimeStateContractExample.tsx`       |
| 后端 CRUD adapter               | `api/runtime-states-api.ts`                        |
| 基座权限                        | `../../base/permissions/permission-runtime.ts` |
| 加载、空数据、错误和无权限      | `components/ReferenceFeedbackExamples.tsx`         |
| 文件上传流程、进度、取消和重试    | `components/ReferenceUploadExample.tsx`            |
| 网络超时、取消、重试与错误归并  | `components/ReferenceNetworkResilienceExample.tsx`  |
| 分页删除后回退 + 详情返回状态保留 | `components/ReferencePaginationRecoveryExample.tsx`  |
| 并发编辑、版本冲突与表单保留   | `components/ReferenceConcurrencyExample.tsx`          |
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

## 3. AI 开发常用场景映射

| 场景                       | 应参考的实现点                                                                 |
| -------------------------- | ------------------------------------------------------------------------------ |
| 普通管理页                 | `ReferenceCrudExample` 的筛选、分页、详情抽屉、危险操作确认和 Query 缓存失效 |
| 审批、派单、工单、结算流程 | `ReferenceBusinessWorkflowExample` 的指标摘要、状态分段、批量操作和只读权限   |
| 新增或编辑表单             | `ReferenceItemFormDrawer` 的字段校验、提交中状态和未保存关闭确认              |
| 主表 + 明细行表单          | `ReferenceComplexFormExample` 的动态明细、联动合计、异步校验和草稿提交       |
| 权限与异常设计             | `ReferencePermissionErrorMatrix` 的权限码、后端错误码和前端表现映射          |
| 需要后端真实契约           | `RuntimeStateContractExample` 和 `runtime-states-api.ts` 的 adapter 分层       |
| 网络稳定性               | `ReferenceNetworkResilienceExample` 的 requestId/取消/重试和错误文案映射 |
| 文件导入或上传             | `ReferenceUploadExample` 的格式、大小、反馈、进度和失败重试                    |
| 列表交互恢复               | `ReferencePaginationRecoveryExample` 的分页回退与详情态恢复                      |
| 乐观锁与并发冲突           | `ReferenceConcurrencyExample` 的版本冲突和重试策略                              |
| 长时间 AI 或后台任务       | `ReferenceAsyncTaskExample` 的步骤、进度、取消和完成反馈                       |
| 页面状态兜底               | `ReferenceFeedbackExamples` 的加载、空数据、错误、无权限和只读表达            |

正式业务落地时，先复制 `scripts/module-contract.example.json` 填写业务契约，再生成模块骨架。
样例中的名称、字段、权限、接口路径、状态值和金额只表达工程模式，不能作为真实需求提交。
模块目录、清单和注册方式见[模块契约](../../../docs/module-contract.md)。
