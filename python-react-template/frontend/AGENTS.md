# AGENTS.md

Windows 原生操作按 [Windows 入口](windows/README.md) 使用本目录 `windows/*.ps1`；Linux 沿用下文 `.sh`。依赖按本机重新安装；`start/restart/stop.ps1` 管理 `.runtime/windows/` 的专属进程记录。

本文件适用于 `frontend/`，继承本套 [`AGENTS.md`](../AGENTS.md) 与源码根规则。
页面、布局、组件、交互、文案和 iframe 适配开始修改前，必须完整阅读并遵循
[`AI UI 设计与样式工程标准`](../../standards/frontend/ai-ui-design-engineering-standard.md)。
[`芯境集成 AI 应用 UI 规范 V2.1`](../../standards/ui/xinjing-integrated-ai-app-ui-standard-20260604.md)
是可选视觉配置档，只有任务、品牌或宿主平台明确要求时才叠加使用。
新增或修改业务功能前，还必须遵循
[`AI 业务功能开发标准`](../../standards/frontend/ai-feature-development-standard.md)。

## 1. 作用范围

本目录是 React 前端源码事实来源。`dist/`、`node_modules/`、`.runtime/` 和
外部发布目标中的 `frontend/` 都是生成层，不在其中修复代码问题。环境包括 `local`、`test`、
`production`，依赖工具固定为 npm 与 `package-lock.json`。

## 2. 模块边界

```text
main -> bootstrap -> AppRuntime -> providers/router
modules -> shared hooks/components/api
platform/integrations -> shared primitives
```

- 页面和业务能力放在 `src/modules/<feature>/`。
- Provider、router 和应用壳只放装配逻辑。
- 两个以上真实复用点出现后才把实现下沉到 `src/shared/`。
- 平台差异通过 `IntegrationRegistry` 和 adapter 处理，不散落到页面。
- 不引入第二套路由、全局状态库、UI 系统或 runtime 配置源。

## 3. 配置与安全

- 配置 schema、`runtime-config.local.json`、`runtime-config.test.json`、`runtime-config.production.json` 和测试
  必须同步修改。
- `api.baseUrl` 默认 `/api`；修改时联动后端、Vite、非 Docker 静态托管和 nginx。
- token 只保存在内存，不能进入 URL、日志、cookie 或 Web Storage。
- iframe 消息同时校验精确 origin allowlist 和 Zod schema。
- `build.env` 只保存非敏感构建默认值，不保存 registry 凭据。

## 4. 脚本契约

- `install.sh` 根据 `package-lock.json` 重建依赖并记录摘要；源码仓库上一级工作区的
  `.dependency-cache/npm` 存在时优先复用，也可用 `NPM_CACHE_DIR` 覆盖，依赖源以项目 .npmrc 为准。
- `start.sh` 允许 `local`、`test`，PID 与日志位于 `.runtime/`。
- `stop.sh` 验证 PID 和进程身份后停止进程组。
- 本地人工启停只能通过 `bash ./start.sh local` 或 `bash ./start.sh test` 和 `bash ./stop.sh`；禁止直接使用 `npm run dev`、`kill`、`pkill` 或 `killall` 管理本目录服务。Playwright 等测试工具临时拉起的隔离子进程属于例外。
- `build.sh` 读取 `build.env` 并生成带 SHA256 清单的 `dist/`。
- `publish.sh` 只发布到显式指定的绝对 `DEPLOY_ROOT/frontend`，不猜测外部交付项目位置。
- `clean.sh` 删除依赖、运行、构建和检查产物，不删除发布目录。
- 依赖安装、清理、构建和发布只能使用对应 Shell 脚本，不得绕过 `package-lock.json` 摘要校验或手工修改 `dist/`。

## 5. 修改顺序

1. 确认路由、API、runtime config、嵌入协议和视口要求。
2. 运行 `npm run api:check`，契约变化时先运行 `npm run api:sync`。
3. 填写 `standards/templates/frontend/ai-ui-design-brief.md`，明确视觉方向、密度、内容优先级和目标视口。
4. 从 `src/modules/reference-examples/README.md` 找到最接近的交互样例，不机械复制视觉风格。
5. 新模块先填写契约并运行 `npm run generate:module`，再为行为补失败测试。
6. 使用 `--app-*` 语义 Token 和模块作用域类名完成实现，删除生成器的 `SCAFFOLD_TODO`。
7. 同步 manifest、配置和 README；只有任务明确包含外部交付项目时才同步部署配置。
8. 检查 loading、空状态、错误、权限、长内容、响应式和 iframe 表现。

## 6. Ant Design 与业务样例

- `src/modules/reference-examples/` 是开发人员和代码 Agent 的实现参考，只在 local
  开发环境注册路由，不得把演示名称、数据或 `/reference-items` 地址当成真实业务值。
- AI 开发任务先按《AI 业务功能开发标准》补齐输入契约和验收条件，再选择样例；信息
  不完整时不得自行虚构业务规则、接口字段或权限逻辑。
- 开发表格、表单、弹窗、上传或反馈状态前，先复用最接近的完整样例，再替换业务契约。
- Ant Design API 以项目固定版本为准。使用 `npm run antd:usage`、
  `npm run antd:lint`，或运行 `npm run antd:query -- demo <Component>` 查询
  本地官方资料，不凭记忆使用旧版 API。
- 业务页面不得直接调用 `fetch`；通过 runtime hook 获取 `apiClient`，并在 API 边界
  校验返回结构、转换用户可见错误。
- 前端接口类型以 `src/generated/api/` 为准，生成目录不得手工修改；网络和 HTTP 异常统一
  使用 `src/shared/api/api-error.ts`，不得向用户展示后端原始异常。
- 权限使用 `PermissionRuntime`、`usePermission` 或 `PermissionGuard`；production 不允许
  local 默认授权，前端守卫不能替代后端鉴权。
- 真实接口参考 `RuntimeStateContractExample`，同时保留 OpenAPI 编译类型、Zod 运行时校验、
  Query 缓存失效、稳定错误码和 `If-Match` 并发控制。
- AI 可以根据业务自主选择视觉方向，但必须先记录设计简报；固定样式使用 CSS，禁止 JSX
  内联样式、`!important`、非 `--app-*` 变量和散落在普通组件 CSS 中的颜色值。
- 模块确需独立视觉语言时使用 `<module>.tokens.css` 隔离视觉常量，不能覆盖全局主题冒充局部设计。

## 7. 测试要求

- schema、registry、消息总线和纯函数使用单元测试。
- Provider、runtime hook 和启动装配使用集成测试。
- `/app`、`/embed`、manifest 和宿主交互使用 Playwright。
- 关键页面使用 axe、键盘和视觉回归；只有人工确认后才更新截图基线。
- 结构、脚本和配置约束保留在 `tests/`，不放进发布产物。

## 8. 完成前验证

```bash
cd frontend
npm run api:check
npm run lint
npm run lint:styles
npm run antd:lint
npm test
npm run build
npm run build:budget
```

入口、路由、runtime、iframe 或 adapter 变化时继续执行：

```bash
npm run test:e2e
```

脚本变化还要执行 Bash 语法检查和一次显式指定目标的临时目录发布；文档变化需要检查
仓库链接、旧目录引用并运行受影响的结构测试。
