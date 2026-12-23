# AGENTS.md

Windows 原生操作按 [Windows 入口](windows/README.md) 使用本目录 `windows/*.ps1`；Linux 沿用下文 `.sh`。依赖按本机重新安装；`start/restart/stop.ps1` 管理 `.runtime/windows/` 的专属进程记录。

本文件适用于 `java-react-template/frontend/`，继承根 `AGENTS.md`。

修改页面前必须阅读 [`AI UI 设计与样式工程标准`](../../standards/frontend/ai-ui-design-engineering-standard.md)、[`芯境 V3.2 项目落地规范`](docs/standards/xinjing-integrated-ai-app-ui-standard-v3.2.md) 和 [`AI 业务功能开发标准`](../../standards/frontend/ai-feature-development-standard.md)。本项目默认按 [`芯境 V3.2 HTML 设计规范`](../../standards/ui/xinjing-integrated-ai-app-ui-standard-v3.2.html) 开发页面。业务样式使用映射后的 `--app-*` Token，不能直接依赖芯境内部变量。

- 页面与 API 放在 `src/modules/<feature>/`；两个以上真实复用点才下沉 `src/shared/`。
- 业务请求必须使用 runtime `apiClient`，统一响应由 `src/shared/api/platform-client.ts` 解析。
- token 由平台认证运行时统一保存到 `sessionStorage`，用于刷新页面后恢复登录态；业务模块不得直接读写 token，不得写入 URL、日志、cookie 或 localStorage。
- 后端动态菜单决定模块可见性，按钮操作同时检查后端权限码。
- 产品路由只包含认证、用户、角色、部门、菜单、字典、操作日志和登录日志；reference examples 仅 local。
- `/embed` 与 `/app/integrations` 已从产品路由移除，现有 iframe 库不得未经需求重新暴露。
- 前端配置统一在 `src/shared/config/app-config.ts` 组装，应用 ID 与展示名称来自 `project.json`，展示版本来自 `package.json`；由构建环境编译进产物，禁止恢复运行时配置文件请求。生产 `localDefaults` 必须为空。token 按应用 ID 与环境隔离，派生项目必须使用唯一 ID。
- `PUBLIC_PATH` 是应用根的唯一配置，统一派生静态资源路径、React Router `basename` 和同源 API 前缀。根部署请求 `/api/...`，子路径 `/aiapp/xxxx/` 请求 `/aiapp/xxxx/api/...`，代理映射到后端 `/api/...`。业务路由、动态菜单和 API 模块保留逻辑路径，不手工拼接应用根。Nginx 示例及验收见 `docs/deployment.md`。
- `.env*` 必须按运行环境、服务监听、接口代理、静态资源等主题使用中文标题和空行分段；每个变量仍须有紧邻的中文备注，说明用途、单位、默认/必填策略和敏感性。新增、删除或重命名变量时同步 `local`、`test`、`production` 模板和构建配置说明。
- OpenAPI 从 Springdoc 获取，设置 `OPENAPI_SOURCE` 运行 `npm run api:sync`；生成目录不手工编辑。
- 样式使用语义 Token，不使用内联样式、私有硬编码色板或 `!important`。
- 修改后最低运行 `npm run lint && npm run lint:styles && npm test && npm run build`；路由或交互变化再运行 E2E。
- 安装、启停、构建和清理使用目录脚本，不手工修改 `dist/`。
- 前端人工开发服务启动、重启、停止只能分别使用 `bash ./start.sh local` 或 `bash ./start.sh test`、`bash ./restart.sh local` 或 `bash ./restart.sh test` 和 `bash ./stop.sh`；不得直接运行 `npm run dev`、`vite`、`kill`、`pkill` 或 `killall` 管理项目服务。
- 前端 npm/Corepack 安装源以项目 `.npmrc` 为准，仓库默认官方源 `https://registry.npmjs.org/`；用户在目标环境明确配置其他源时按其配置执行，不用脚本默认值或机器登录环境的 registry 变量覆盖。排查用 `bash ./install.sh --check-registry`，不直接重装依赖来检查配置。
