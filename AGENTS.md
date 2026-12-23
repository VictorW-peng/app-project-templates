# 仓库协作规则

本文件是本仓库最高级协作契约。修改前先读取目标工程和目录最近的 AGENTS.md；技术细则各归所属工程，不交叉套用。

## 工程与文档入口

| 工程 | 定位 | 专项规则 | 文档 |
| --- | --- | --- | --- |
| java-react-template/ | 原完整版 Java + React，保留若依管理体系 | [Java 规则](java-react-template/AGENTS.md) | [Java 文档](java-react-template/docs/README.md) |
| python-react-template/ | 恢复的原 FastAPI + React 框架 | [Python 规则](python-react-template/AGENTS.md) | [Python 文档](python-react-template/docs/README.md) |
| python-mcp-template/ | 独立纯 Python MCP，无 React | [MCP 规则](python-mcp-template/AGENTS.md) | [MCP 文档](python-mcp-template/docs/README.md) |
| java-service-template/ | 独立 Spring Boot 服务，无前端与若依管理体系 | [独立 Java 规则](java-service-template/AGENTS.md) | [独立 Java 文档](java-service-template/docs/README.md) |
| python-service-template/ | 独立 Python HTTP/CLI 模板，无前端 | [独立 Python 规则](python-service-template/AGENTS.md) | [独立 Python 文档](python-service-template/docs/README.md) |

使用、能力选择、派生流程和当前状态分别在各工程自己的 docs/ 维护，入口见上表。可复用的通用规范集中在根 [standards/](standards/README.md)；各项目自己的专项规范、初始化契约与测试仍在项目内维护。仓库根不设总 docs/ 或统一状态记录。历史文档和本机备份不参与当前构建，历史命令不构成操作授权。

## 共同约定

- Windows 原生操作使用各程序 `windows/` 中的 PowerShell 入口，先读该目录 README；Linux 继续使用原 `.sh`。下文各工程 Shell 操作约定在 Windows 上对应同名 `.ps1`，保持相同配置、工具链与数据库边界。Windows 状态在 `.runtime/windows/`，Python 默认 `.venv-windows/`，分别管理进程与依赖；验证记录区分操作系统。
- 先检查当前文件和 git status，搜索已有实现、权限与测试，保留未提交工作、真实配置和凭据。历史记录不能代替本次验证。
- 首次建立业务项目或能力增删时，按目标工程的使用/初始化指南集中确认运行形态（Web 的独立系统/嵌入页面，独立服务的 HTTP/CLI）、认证归属、路径和相关能力；已有决定直接复用，未答复项保持待定。日常问答、修复和启停不重复询问。
- 环境包括 local、test、production；两套 Web 的业务 API 使用 /api，PUBLIC_PATH 与实际部署前缀一致。Java 与 Python 的认证、响应、配置、数据库模型和工具链按本版规范分别维护。
- java-react-template 保持 RuoYi、Spring Security、MyBatis XML、PageHelper、PostgreSQL 及既有模块边界；python-react-template 保持原 FastAPI/SQLAlchemy 分层。java-service-template 与 python-service-template 的精简结构和可选依赖按各自规则维护，不自动引入完整 Web 平台能力。不得因文档或普通业务任务升级依赖、重建锁文件或改变既有变量语义。
- 业务页面使用本版 runtime apiClient，不直接 fetch/axios，不自行管理令牌。新增正式业务须先按本版模板明确接口、数据、权限、错误、事务和验收，未知事项不得编造。
- 数据库结构、迁移和种子由 DBA/独立变更流程处理；应用、安装、构建、启动、健康检查和默认测试不得自动建库、建表、迁移、初始化或修复业务数据。
- 凭据不提交、不写进文档、日志、URL 或交付模板。新增/变更 .env 和变量模板按主题使用中文标题和空行，每个变量上一行注明用途、单位、默认策略；敏感项注明运行环境注入。
- 各程序直接维护并提交 `.env.local`、`.env.test`、`.env.production`，不另设 example 副本。标准文件仅含可提交默认值和占位值；本机覆盖 `.env.<环境>.local`、`.env.private` 保持 Git 忽略且不入包。Java 后端已有私有配置由同环境覆盖文件承接，进程环境优先。
- 安装、启停、构建、验证和清理使用所在目录脚本。人工启停不得直接使用 uvicorn、npm run dev、kill/pkill/killall，不绕过 PID 身份校验；测试框架临时子进程按本版规则管理。
- 各程序在自己的目录 build.sh 构建，Java 后端完整验证用 verify.sh；不恢复仓库根 release 聚合，不要求先提交或工作区干净。Python/MCP 虚拟环境和依赖分别维护，不跨系统复制 node_modules、.venv 或运行缓存。
- npm/Corepack 源以项目 .npmrc 为准，默认官方 npm；Python/MCP 按自己的受控依赖配置，不修改全局源、不为换源升级版本。具体安装约束见各工程规则。
- 不擅自操作远程服务器、生产数据库、容器、代理或外部发布目录。删除、终止进程、数据库写入或发布覆盖前核对精确目标、影响和回滚方式；已有授权不重复询问。
- 根 standards/ 只维护可复用的通用规范与通用空白模板；项目自己的框架/业务规范、初始化指南、专项设计模板和实际设计在所属项目 docs/ 维护，契约测试在所属项目 tests/ 维护。AGENTS 是就近执行规则，源码旁模块 README 保留；不把项目专属要求抽成公共强制项。
- 实质进展更新所涉及工程的 docs/STATUS.md；只保留当前实现、最近验证和待办，历史变更通过 Git 追溯，不逐轮复制状态快照，也不在仓库根堆叠交接和进度文件。

五套模板分别独立使用。按本套初始化指南直接复制、改写项目身份和目标文档；保留本套脚本、配置、锁文件、测试与 DBA 输入，采用的公共规范复制到目标并调整引用。修改规范时同步所属项目的初始化契约。

## 验证与交付说明

- 前端行为变化最低运行 lint、lint:styles、npm test、build；Java/Python 后端、独立服务与 MCP 运行所在目录 verify.sh。接口变化验证认证/权限设计、路径、请求和响应及 OpenAPI 一致；未接入权限体系的模板不得虚构权限码已验证。
- 纯文档整理检查链接、旧路径、文档/复制契约测试及受影响脚本语法；不因此重复完整业务构建或扩展手机、截图和响应式验收。
- 缺少环境或真实依赖时报告具体限制。完成时说明变更、关键文件、实际检查、未验证项与剩余风险，区分文件生成、检查通过、运行成功与目标验收。
