# 仓库协作规则

本文件是本仓库最高级协作契约。修改前先读取目标工程和目录最近的 `AGENTS.md`；各工程的技术细则归属各自目录，不交叉套用。

## 工程与文档入口

| 工程 | 定位 | 专项规则 | 文档 |
| --- | --- | --- | --- |
| `react-frontend-template/` | 可插拔前端基座 | [前端规则](react-frontend-template/AGENTS.md) | [前端文档](react-frontend-template/docs/README.md) |
| `java-backend-template/` | Spring Boot 应用后端 | [Java 规则](java-backend-template/AGENTS.md) | [Java 文档](java-backend-template/docs/README.md) |
| `python-backend-template/` | FastAPI 应用后端 | [Python 规则](python-backend-template/AGENTS.md) | [Python 文档](python-backend-template/docs/README.md) |
| `java-service-template/` | 独立 Spring Boot 服务 | [独立 Java 规则](java-service-template/AGENTS.md) | [独立 Java 文档](java-service-template/docs/README.md) |
| `python-service-template/` | 独立 Python HTTP/CLI 模板 | [独立 Python 规则](python-service-template/AGENTS.md) | [独立 Python 文档](python-service-template/docs/README.md) |

使用说明、派生流程和当前状态分别在各工程自己的 `docs/` 中维护。跨项目可复用的通用规范集中在根 [standards/](standards/README.md)；各项目自己的初始化契约、框架/业务规范与测试仍在项目内维护。仓库根不设总 `docs/` 或统一状态记录。

## Agent skills

### Issue tracker

使用仓库根目录 `.scratch/` 统一管理需求和任务。
详见 [.agents/docs/issue-tracker.md](.agents/docs/issue-tracker.md)。

### Triage labels

使用五个标准任务分类标签。
详见 [.agents/docs/triage-labels.md](.agents/docs/triage-labels.md)。

### Domain docs

采用多上下文模式，各工程独立维护领域术语和架构决策。
详见 [.agents/docs/domain.md](.agents/docs/domain.md)。

## 共同约定

- Windows 原生操作使用工程根 `service.ps1`（先读 `scripts/windows/README.md`），Linux 使用 `bash service.sh`。Windows 运行状态放在 `.runtime/windows/`，Python 虚拟环境默认 `.venv-windows/`；验证记录须区分操作系统。
- 修改前先检查当前文件与 `git status`，搜索已有实现、权限与测试，保留未提交工作、真实配置和凭据。
- 端口分配：前端 `15010`、Java 后端 `15011`、Python 后端 `15012`、Java 服务 `15013`、Python 服务 `15014`。环境只允许 `local`、`test`、`production` 三套。
- 业务 API 统一使用 `/api` 前缀；认证接口遵循 [standards/auth-contract.md](standards/auth-contract.md)，Java 与 Python 两个应用后端实现同一契约。
- 前端基座按 [模块契约](react-frontend-template/docs/module-contract.md) 组织业务能力，基座仅允许 `src/app/modules/registry.ts` 导入模块清单；Agent 等 AI 能力模块挂载进前端基座，网页通过 `/api/auth/me` 复核会话，后端与 Agent 服务之间的身份与权限复核遵循 [standards/agent-access-v1.md](standards/agent-access-v1.md) 的受保护内部契约（`POST /api/internal/agent/v1/{resolve,decide,tooling/in-use}`）。
- 数据库实例、账号与基础授权由环境提供方准备。应用后端仅通过 PostgreSQL 受控迁移入口核对目标归属、权限和历史，并持锁执行经审核的版本化修订：开发专库确认后默认 `auto`，测试与生产默认 `validate`，独立迁移与显式 `auto` 均使用当前环境的应用账号；首管由受控命令单独开通。Oracle 沿用外部 DBA 流程。禁止自动建库、接管无归属旧库或修复业务数据。安装、构建、离线检查、健康探针、默认测试与发布打包均不写库。
- 凭据不得提交，也不得写入文档、日志、URL 或交付模板。新增或变更 `.env` 变量须按主题使用中文标题和空行分段，每个变量上一行注明用途、单位与默认策略，敏感项注明需由运行环境注入。
- 安装、启停、构建、验证和清理统一使用所在目录脚本。人工启停不得直接运行 `uvicorn`、`npm run dev` 或使用 `kill`/`pkill`/`killall`，不得绕过 PID 身份校验；测试框架为临时端口拉起的隔离子进程按各工程测试规则管理。
- 各程序在自己目录内使用 `service.sh build` 或 `service.ps1 build` 构建，完整验证使用 `verify`。可直接从当前源码执行 `docker build`，无需先提交或保持工作区干净。正式发布仅在 Linux 下使用工程内 `scripts/release.py` 从业务 Git 标签取源码，要求业务仓库干净、当前提交与标签一致且模板与业务清单校验通过。禁止仓库根聚合发布。各系统虚拟环境和依赖分别维护，不跨系统复制 `node_modules`、`.venv` 或运行缓存。
- npm/Corepack 源以项目 `.npmrc` 为准；Python 遵循各工程受控依赖配置，不修改全局源，也不为换源升级依赖版本。
- Windows 仅支持 `local`、`test` 原生运行及 `production` 本地构建；Linux 另支持原生生产运行和 Compose 部署。生产部署统一使用版本化产物，配置与凭据由目标环境提供。未经明确授权，不操作远程服务器、生产数据库、容器、代理或外部发布目录。执行删除、终止进程、数据库写入或发布覆盖前，须先核对精确目标、影响范围和回滚方式。
- 根 `standards/` 只维护跨项目通用的规范、认证与服务间契约及通用模板；项目专属的框架/业务规范、初始化指南和契约测试在所属工程内维护。
- 新需求或实质改动落地时，就近同步对应工程的现行文档与 `docs/STATUS.md`；文档只描述现行事实、最近验证与待办，不在文档中保留旧版迁移过程，历史演进通过 Git 追溯。

## 派生规则

五套模板分别独立使用。完整 Web 应用由 `react-frontend-template` 配合 `java-backend-template`（或 `python-backend-template`）组成；Agent 等 AI 能力模块挂载进前端基座；旁挂算法或工具服务选用独立服务模板。派生项目按各工程初始化指南直接复制并定点改写项目身份与目标文档，完整保留脚手架脚本、`Dockerfile`、`.dockerignore`、`compose.yaml`、`deploy/`、`template.json`、`startup.json`、配置样例、锁文件、测试与 DBA 输入，按 `docs/delivery.md` 创建业务 `application.json`，将采用的公共规范复制到目标仓库并调整相对引用。修改工程规范时同步更新所属工程的初始化契约。

## 验证与交付说明

- 前端行为变化最低运行 `api:check`、`lint`、`lint:styles`、`npm test`、`build`；Java/Python 后端与独立服务在所在目录运行 `bash service.sh verify` 或 `./service.ps1 verify`，并另行记录 Linux 发布与真实镜像验证结果。接口变化须核对认证/权限设计、路径、请求响应形状以及 OpenAPI 一致性。
- 纯文档整理须检查相对链接、锚点、旧路径引用、文档/复制契约测试及受影响脚本语法。
- 缺少环境或真实依赖时如实报告具体限制。完成交付时说明变更摘要、关键文件、实际检查项、未验证项与剩余风险，明确区分文件生成、静态检查通过、运行成功与目标验收。

## 项目环境 v2

配置变更须同步维护 `startup.json` 的框架或业务输入、中文 `.env.example` 与回归测试。仓库只提交公开样例，忽略三套私有环境文件、`.startup/` 和运行状态目录。命令与进程须保持同一 `APP_ENV`，外部配置文件仅由本组件进程通过 `APP_ENV_FILE` 指定。配置按“进程显式值 > 选定环境文件 > 声明安全默认值”优先级生效。禁止向构建产物、日志、浏览器和交付包传入私有配置。
