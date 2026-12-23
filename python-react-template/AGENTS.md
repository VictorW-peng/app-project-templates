# Python + React 工程协作规则

Windows 原生安装、启停、验证、构建和清理分别使用 [前端 Windows 入口](frontend/windows/README.md) 和 [后端 Windows 入口](backend/windows/README.md)；Linux 沿用下文 `.sh`。Windows Python 使用 `.venv-windows/`，进程状态使用 `.runtime/windows/`；Linux wheels 的交付目标保持不变。

本文件是本套 Python + React 的专项协作契约，维护仓库内同时遵循上级规则，复制为独立项目后作为本项目根契约。修改具体范围前，继续读取该目录最近的 `AGENTS.md`。

本仓库是 React + FastAPI 企业应用源码脚手架，不是已完成业务定制的正式系统。本套源码包含 `frontend/`、`backend/` 与 `docs/`；发布、安装和运行模板属于仓库外的独立交付项目。不要把示例名称、地址、账号或数据当成真实业务值。

前后端分别在自己的目录使用 build.sh [local|test|production]，默认 production。发布使用各自 publish.sh，需显式目标目录与相应授权；生产配置模板为 backend/.env.production，真实配置由运行环境注入。

PUBLIC_PATH 与部署应用根一致；本地前端 8002、后端 8000。依赖、认证、数据库与其他模板分别维护，实际检查和待验收项见 docs/STATUS.md。

## 1. 开始前准备

Python 通用写法采用[Python 通用开发规范](../standards/python/python-development-standard.md)；FastAPI、SQLAlchemy、认证、接口和初始化契约仍以本项目规则为准。

- 维护或初始化模板时先阅读 [`docs/template-initialization.md`](docs/template-initialization.md)；开发业务功能时阅读 [`docs/development.md`](docs/development.md)，再阅读目标目录的 `AGENTS.md`。
- 修改前运行 `git status --short`，保留维护者已有改动。
- 先搜索现有模块、配置、接口和测试，确认真实行为后再修改。
- Windows 开发建议使用 PowerShell 7、Node.js 22/24、npm 10/11、Python 3.13 和 uv。
- Linux 构建使用 Bash；项目脚本不固定公共或内部依赖源。

## 2. 仓库地图

| 路径 | 职责 | 继续阅读 |
| --- | --- | --- |
| `frontend/` | React、运行时配置、iframe 接入、UI 标准和测试 | [`frontend/AGENTS.md`](frontend/AGENTS.md) |
| `backend/` | FastAPI、数据库访问、调度、可观测性和测试 | [`backend/AGENTS.md`](backend/AGENTS.md) |
| `docs/template-initialization.md` | 模板维护与初始化；不进入最终业务项目 | [模板初始化指南](docs/template-initialization.md) |
| `docs/development.md` | 业务开发提示词、CLI、生成器和交付检查；随源码进入目标项目 | [AI 业务开发指南](docs/development.md) |

README 解释使用方式，AGENTS 规定修改方式，标准文档记录设计约束，代码和测试决定当前行为。不要维护相互冲突的第二套说明。

## 3. 源码与交付边界

- `frontend/` 和 `backend/` 是可独立开发、测试和构建的源码项目。
- 两个项目的 `dist/` 都是临时生成物，不手工修改、不提交。
- `publish.sh` 只接受显式的 `--deploy-root` 或 `DEPLOY_ROOT`，并分别发布到目标目录的 `frontend/`、`backend/`。
- 本仓库不保存 Docker Compose、离线镜像、安装脚本或服务器运行目录；除非任务明确包含外部交付项目，否则不要修改仓库外的发布内容。
- 数据库结构由外部 DBA/变更流程管理。本后端不包含 Alembic 或自动建表、自动迁移能力。

### 3.1 开发风险控制

- 应用启动、安装、构建、发布和健康检查只能连接数据库并执行必要的运行时检查，禁止自动建库、建 schema、建表、改表、迁移、初始化种子、清理数据或修复数据。业务 API 的数据写入必须来自明确的授权请求，并经过事务、权限和审计设计。
- 数据库结构和初始化数据只能由 DBA/数据库变更流程执行。初始化输入位于 `backend/docs/database/`；AI 和开发者不得把其中 SQL 接入启动钩子、安装脚本、测试默认启动流程或发布脚本。
- 手工启动/停止本地前后端必须分别使用 `bash ./start.sh local` 或 `bash ./start.sh test` 和 `bash ./stop.sh`。禁止直接运行 `uvicorn`、`npm run dev`、`kill`、`pkill` 或 `killall` 管理项目服务；测试框架为临时端口自动拉起的子进程除外。
- 依赖安装和清理必须使用目录自带的 `install.sh`、`clean.sh`；依赖元数据变更必须同步锁文件并重新安装，不得用全局环境或临时命令绕过锁摘要校验。
- 发布必须使用 `publish.sh` 并显式提供绝对 `DEPLOY_ROOT`。未经用户明确授权，不连接或修改远程服务器、生产数据库、反向代理、容器和外部运行目录。
- 任何会删除文件、终止进程、修改数据库、覆盖发布目录或写入远程环境的操作，先说明目标、范围、回滚方式和验证方式；未获明确授权时只做只读检查或修改源码。

## 4. 从模板派生新项目

- 初始化 AI 必须先在模板仓库中阅读 `docs/template-initialization.md`，但不得把该模板控制文档和根模板测试复制到目标业务项目。
- 从一个已验证的提交或版本标签完整复制 `.gitattributes`、`.gitignore`、`docs/development.md`、`docs/README.md`、`frontend/` 和 `backend/`，保留其中的 AI 规范、设计模板、CLI、生成器、参考模块、OpenAPI 工具、配置模板、测试和锁文件。
- 根 `AGENTS.md` 和 `README.md` 只能作为生成目标项目文档的基础；复制后必须改写为真实项目契约。前后端 README 的项目身份和模块说明也必须同步更新。
- 不复制模板仓库的 `.git/`，也不复制 `node_modules/`、`.venv/`、`dist/`、`.runtime/`、缓存、日志、测试报告、未跟踪的私有环境覆盖或真实凭据。已跟踪的非敏感 `.env.<env>` 和 runtime JSON 是项目工具所需配置模板，必须保留。
- 外部交付项目和服务器运行目录不属于本源码模板；只有任务明确要求时才单独初始化或关联。
- 初始化时统一替换项目标识、服务名称、应用 ID、可观测性命名空间和示例连接名称，并同步测试、运行时配置与已跟踪 OpenAPI 基线中的项目身份；不能只改显示名称。
- 新项目初始化只做文件复制、项目标识替换和文档改写。不得安装依赖、启动服务、连接数据库、生成 OpenAPI、编译、构建或运行前后端检查；模板内已有测试、锁文件和生成基线照常保留，待实际业务开发时再验证。
- `reference-examples` 可以作为 local 环境的工程参考保留，但不得被注册成 production 业务功能或沿用其示例数据。
- 详细复制清单、文档改写步骤和初始化提示词见 [`docs/template-initialization.md`](docs/template-initialization.md)。

## 5. 架构与配置契约

- 环境为 `local`、`test`、`production`，三份标准 .env 文件保存可提交默认值和占位值。
- 前端配置源是 `frontend/runtime-config/runtime-config.<env>.json`。
- 后端配置源是 `backend/.env.<env>`；真实密码、Token、数据库连接和证书只在目标环境注入。
- 前端 `api.baseUrl`、后端 `APP__API_PREFIX`、Vite 代理和生产反向代理默认统一为 `/api`。
- 前端业务模块放在 `frontend/src/modules/<feature>/`，通过 runtime hook 获取配置、认证、API 和平台能力。
- 后端保持 `API -> AppState -> Repository/Service -> Database`，`backend/src/app/bootstrap/` 是唯一 Composition Root。
- 前后端契约变化以 FastAPI OpenAPI 为事实源，并同步生成前端类型；不要手写另一套漂移的接口类型。
- 前端 UI 遵循 [`AI UI 设计与样式工程标准`](../standards/frontend/ai-ui-design-engineering-standard.md)。
- 数据库代码遵循 [`PostgreSQL 数据库规范`](../standards/database/postgresql-database-standard-v1.1.md)和[`双数据库兼容标准`](backend/docs/standards/database-compatibility-standard.md)。

## 6. AI 修改流程

1. 明确业务目标、API、数据、错误、权限、UI 和验收标准；信息不足时列出假设。
2. 搜索现有参考模块，复用项目约定，不复制示例业务语义。
3. 行为变化先补测试，再做满足需求的最小实现。
4. 跨层修改按“后端契约与实现 -> OpenAPI 同步 -> 前端实现 -> 文档”联动。
5. 运行与范围匹配的验证，并报告未运行项和原因。
6. 清理 `node_modules`、`.venv`、缓存、构建产物和临时文件后再交付脚手架变更；启停、安装和清理只能调用项目脚本。

不要为未来能力预建空目录、空接口、通用 `BaseCRUD`、第二套配置或重复脚本。不要猜测业务字段、权限规则和数据库结构。

## 7. 验证矩阵

| 改动范围 | 最低验证 |
| --- | --- |
| 模板初始化文档或复制边界 | 在模板仓库运行 `python -m unittest discover tests -v`，并检查目标复制清单；不得在新生成的项目中安装、编译或构建 |
| 业务文档或脚手架元数据 | 检查链接与旧路径引用，运行受影响项目的文档/结构测试 |
| 前端 | 在 `frontend/` 运行 `npm run lint && npm test && npm run build`；入口变化再跑 E2E |
| 后端 | 在 `backend/` 运行 `bash ./verify.sh` |
| 发布脚本 | Shell 语法、发布契约测试和一次临时目录发布 |
| 跨层改造 | 同时完成前后端验证和 OpenAPI 类型同步检查 |

验证失败必须修复根因，不删除测试或放宽约束制造通过结果。

## 8. 完成标准

- 源码、临时构建产物和外部交付项目职责清楚。
- README、AGENTS、标准、脚本和测试使用同一套目录与环境事实。
- 示例数据仍然是可识别的示例，没有被误写成真实业务默认值。
- 未自动修改数据库结构、初始化数据或执行未经批准的数据库变更。
- 本地服务只通过 `start.sh` / `stop.sh` 管理，未直接杀进程或绕过依赖锁校验。
- 必要验证通过；未执行的联网安装、真实数据库或容器集成测试明确列出。
- 最终说明包含变更摘要、关键文件、验证结果、未验证项和剩余风险。

跨项目通用要求可查阅 [公共规范库](../standards/README.md)；本项目自己的初始化、框架/业务规范和契约测试仍由本项目维护。
