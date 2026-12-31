# React 前端基座（react-frontend-template）

可插拔 React 前端工程基座：将认证、权限、运行时配置、HTTP 客户端、统一错误处理、可观测性、iframe 嵌入协议与应用壳沉淀在基座层，业务功能按模块独立接入。认证链路实现 [应用认证契约](../standards/auth-contract.md) 定义的 `/api/auth/*`，并支持直接挂载 Agent 对话等外部能力模块（见 [宿主契约](docs/host-contract.md)）。

基座内置清透秩序蓝（Precision Hybrid）Agentic UI 设计系统与 6+6 白盒组件，统一适配 Java 应用后端（默认 `15011`）、Python 应用后端（`15012`）及轻量 Agent 同端口服务（`15016`）。本地账号密码登录后默认进入只读产线工装台账，获授权成员可通过右上角用户菜单管理成员和角色。派生应用请先按 [接口同步说明](docs/guide.md#派生后同步接口) 更新前端 OpenAPI 快照。

## 目录结构与默认端口

```text
react-frontend-template/
├── src/
│   ├── base/          基座核心：认证、权限、HTTP、错误、可观测、嵌入与极简壳
│   ├── shared/        跨模块复用的白盒原语（ui/）、Agentic 积木（blocks/）与工具
│   ├── app/           应用装配与唯一模块注册表（src/app/modules/registry.ts）
│   └── modules/       可插拔业务能力目录（每个目录通过 manifest.ts 声明接入）
├── runtime-config/    local / test / production 三套浏览器公开运行配置
├── deploy/nginx/      生产 Nginx 站点模板与启动脚本
└── docs/              使用指南、模块/宿主契约、内置前端规范与交付文档
```

| 配置项 | 默认值 |
| --- | --- |
| 本地开发与站点端口 | `15010` |
| 默认后端代理（`API_PROXY_TARGET`） | `http://127.0.0.1:15011`（可切换 Python `15012` 或轻量 Agent `15016`） |
| Agent 代理（`AGENT_PROXY_TARGET`） | 非空时启用 `/api/agent/` 代理转发 |

## 独立源码首次运行

本机需提前安装 Git、Python 3.13 与项目要求的 Node.js / npm 工具链。在当前模板目录执行：

- **准备本机配置与依赖**：运行 `.\service.ps1 setup local`（Windows）或 `bash service.sh setup local`（Linux）。命令会按 `startup.json` 生成被 Git 忽略的 `.env.local`、`.env.test`、`.env.production` 并安装依赖，保留已有配置，不启动服务。
- **拉取更新后同步环境**：运行 `.\service.ps1 update local` 或 `bash service.sh update local`。命令会按 `startup.json` 补齐新增默认配置项与注释槽位（不覆盖你的手工值），并在锁文件变化时自动重新安装依赖，不启动服务。
- **直接启动服务**：运行 `start local`（后台）或 `run local`（前台）。如果缺少本地私有环境文件或上次初始化尚未完成，脚本会自动补全配置并校验后启动。

> 若当前处于初始化器装配的多组件项目，请从业务仓库根目录使用 `scripts/dev.ps1` / `scripts/dev.sh`。当显式设置了 `APP_ENV_FILE` 时，脚本沿用外部配置文件，不再执行 `setup` 或 `update`。私有环境文件不得提交到 Git。

## 日常命令与容器运行

| 操作 | Linux | Windows |
| --- | --- | --- |
| 安装依赖 | `bash service.sh install` | `.\service.ps1 install` |
| 完整验证 | `bash service.sh verify` | `.\service.ps1 verify` |
| 生产构建 | `bash service.sh build production` | `.\service.ps1 build production` |
| 前台运行 / 后台启动 | `bash service.sh run local` / `start local` | `.\service.ps1 run local` / `start local` |
| 状态查看 / 停止服务 | `bash service.sh status` / `stop` | `.\service.ps1 status` / `stop` |

涉及路由、入口或代理改动时，建议补充执行 `npm run test:e2e`。

在 Linux 环境可直接从源码构建并运行生产 Nginx 容器：

```bash
docker build -t react-frontend-template:local .
docker compose up -d --build
```

Linux 原生生产运行方式（`bash service.sh install production` 与独立 Nginx 配置）详见 [使用指南](docs/guide.md)。

## 文档导航

- [使用指南](docs/guide.md)：环境要求、安装启停、页面路由、模块化开发、嵌入调试与生产部署
- [模块契约](docs/module-contract.md)：模块目录、`manifest.ts`、注册表、守卫与身份事件规则
- [宿主契约](docs/host-contract.md)：外部模块（如 Agent 对话）依赖的稳定运行时接口与代理约定
- [内置前端与 UI 规范](docs/standards/)：技术栈选型、Agentic UI 设计系统与白盒组件标准
- [Windows 入口说明](scripts/windows/README.md) · [构建与正式发布](docs/delivery.md) · [验证状态](docs/STATUS.md) · [开发协作规则](AGENTS.md)
