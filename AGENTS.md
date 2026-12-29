# 仓库协作规则

本文件是本仓库最高级协作契约。修改前先读取目标工程和目录最近的 AGENTS.md；技术细则各归所属工程，不交叉套用。

## 工程与文档入口

| 工程 | 定位 | 专项规则 | 文档 |
| --- | --- | --- | --- |
| react-frontend-template/ | 可插拔前端基座 | [前端规则](react-frontend-template/AGENTS.md) | [前端文档](react-frontend-template/docs/README.md) |
| java-backend-template/ | Spring Boot 应用后端 | [Java 规则](java-backend-template/AGENTS.md) | [Java 文档](java-backend-template/docs/README.md) |
| python-backend-template/ | FastAPI 应用后端 | [Python 规则](python-backend-template/AGENTS.md) | [Python 文档](python-backend-template/docs/README.md) |
| java-service-template/ | 独立 Spring Boot 服务 | [独立 Java 规则](java-service-template/AGENTS.md) | [独立 Java 文档](java-service-template/docs/README.md) |
| python-service-template/ | 独立 Python HTTP/CLI 模板 | [独立 Python 规则](python-service-template/AGENTS.md) | [独立 Python 文档](python-service-template/docs/README.md) |

使用、派生流程和当前状态分别在各工程自己的 docs/ 维护。可复用的通用规范集中在根 [standards/](standards/README.md)；各项目自己的初始化契约、框架/业务规范与测试仍在项目内维护。仓库根不设总 docs/ 或统一状态记录。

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

- Windows 原生使用工程根 `service.ps1`，先读 `scripts/windows/README.md`。Linux 使用 `bash service.sh`。Windows 状态在 `.runtime/windows/`，Python 默认 `.venv-windows/`；验证记录区分操作系统。
- 先检查当前文件和 git status，搜索已有实现、权限与测试，保留未提交工作、真实配置和凭据。
- 端口分配：前端 15010、Java 后端 15011、Python 后端 15012、Java 服务 15013、Python 服务 15014。只允许 local、test、production 三套环境。
- 业务 API 统一使用 `/api` 前缀；认证接口遵循 [standards/auth-contract.md](standards/auth-contract.md)，两个后端实现同一契约。
- 前端基座按 [模块契约](react-frontend-template/docs/module-contract.md) 组织业务能力：基座层永不 import 模块；agent 等 AI 能力模块挂载进基座，其服务信任基座身份（`/api/auth/me` 为服务间身份桥）。
- 库、账号和基础授权由环境提供方准备。仅新版应用后端可在 PostgreSQL 受控迁移入口核对目标、权限和历史并持锁执行经审核的版本化修订。开发专库确认后默认 auto，测试及生产默认 validate，独立迁移与显式 auto 均使用当前环境的应用账号。首管由受控命令单独开通。Oracle 沿用 DBA 流程。禁止自动接管旧库、建库或修复数据。安装、构建、离线检查、健康探针、默认测试与发布打包不写库。
- 凭据不提交、不写进文档、日志、URL 或交付模板。新增/变更 .env 变量按主题使用中文标题和空行分段，每个变量上一行注明用途、单位、默认策略；敏感项注明运行环境注入。
- 安装、启停、构建、验证和清理使用所在目录脚本。人工启停不得直接使用 uvicorn、npm run dev、kill/pkill/killall，不绕过 PID 身份校验；测试框架临时子进程按本版规则管理。
- 各程序在自己的目录用 `service.sh build` 或 `service.ps1 build` 构建，完整验证用 `verify`。可直接从当前源码 `docker build`，无需提交或干净工作区。正式发布仅在 Linux 用工程内 `scripts/release.py` 从业务 Git 标签取源码，要求整个业务仓库干净、当前提交与标签一致、模板和业务清单校验通过。禁止仓库根聚合发布。Python 虚拟环境和依赖分别维护，不跨系统复制 node_modules、.venv 或运行缓存。
- npm/Corepack 源以项目 .npmrc 为准；Python 按自己的受控依赖配置，不修改全局源、不为换源升级版本。
- Windows 仅支持 local、test 原生运行，允许 production 本地构建。Linux 另支持原生生产运行和 Compose 部署。生产部署使用版本化产物，配置和凭据在目标环境提供。取消旧命令和外部目录复制入口，不擅自操作远程服务器、生产数据库、容器、代理或外部发布目录。删除、终止进程、数据库写入或发布覆盖前核对精确目标、影响和回滚方式。
- 根 standards/ 只维护可复用的通用规范、认证契约与通用模板；项目自己的框架/业务规范、初始化指南和契约测试在所属项目内维护。
- 实质进展更新所涉及工程的 docs/STATUS.md；只保留当前实现、最近验证和待办，历史变更通过 Git 追溯。

## 派生规则

五套模板分别独立使用。完整 Web 应用 = `react-frontend-template + java-backend-template`（或 `+ python-backend-template`）；agent 等 AI 能力模块挂载进前端基座；旁挂算法或工具服务用独立服务模板。按本套初始化指南直接复制、改写项目身份和目标文档；保留本套脚本、Dockerfile、.dockerignore、compose.yaml、deploy/、template.json、配置、锁文件、测试与 DBA 输入，按本套 docs/delivery.md 创建业务 application.json，采用的公共规范复制到目标并调整引用。修改规范时同步所属项目的初始化契约。

## 验证与交付说明

- 前端行为变化最低运行 api:check、lint、lint:styles、npm test、build；Java/Python 后端与独立服务运行所在目录 `bash service.sh verify` 或 `./service.ps1 verify`，另行记录 Linux 发布与真实镜像验证结果。接口变化验证认证/权限设计、路径、请求和响应及 OpenAPI 一致。
- 纯文档整理检查链接、旧路径、文档/复制契约测试及受影响脚本语法。
- 缺少环境或真实依赖时报告具体限制。完成时说明变更、关键文件、实际检查、未验证项与剩余风险，区分文件生成、检查通过、运行成功与目标验收。

## 项目环境 v2

配置变更同步维护 `startup.json` 的框架或业务输入、中文 `.env.example` 与回归测试。只提交样例，忽略三套私有环境文件、`.startup/` 和运行状态。命令或进程选择 `APP_ENV`，外部文件仅由本组件进程指定 `APP_ENV_FILE`。进程显式值优先，随后为选定文件和声明安全默认。禁止向构建、日志、浏览器和交付包传入私有配置。
