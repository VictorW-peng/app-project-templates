# Python 后端模板协作规则

本文件是 `python-backend-template` 的专项协作契约。在模板维护仓内同时遵循仓库根 `AGENTS.md`，派生为独立项目后作为项目根契约。修改具体模块前，请继续阅读目标目录最近的 `AGENTS.md`。

本模板是 FastAPI 认证与业务后端源码脚手架，其中的示例名称、地址、账号与数据均为模板占位值，不是真实业务配置。

## 1. 开始前准备

- Python 通用写法遵循 [Python 通用开发规范](../standards/python/python-development-standard.md)；数据库结构与 SQL 遵循 [PostgreSQL 数据库使用规范 v1.1](../standards/database/postgresql-database-standard-v1.1.md)。
- 数据库兼容边界遵循 [PostgreSQL 与 Oracle 数据库兼容标准](docs/standards/database-compatibility-standard.md)；外置 SQL 遵循 [SQL Mapper 约定](docs/standards/sql-mapper.md)。
- 认证接口以 [应用认证契约](../standards/auth-contract.md) 为准。本模板实现 `/api/auth/*` 四个端点：`POST /api/auth/login`、`GET /api/auth/me`、`POST /api/auth/logout`、`PUT /api/auth/password`。
- 维护或派生模板先读 [docs/initialization.md](docs/initialization.md)；开发业务功能先读 [docs/development.md](docs/development.md)。
- 修改前先运行 `git status --short`，保留维护者已有改动；先搜索现有模块、配置、接口与测试，确认真实行为后再修改。
- Windows 开发使用 PowerShell 7、Python 3.13 与 uv；Linux 使用 Bash。依赖源沿用机器既有配置，脚本不固定公共或内部源。

## 2. 仓库地图

| 路径 | 职责 |
| --- | --- |
| `src/app/` | FastAPI 应用源码 |
| `tests/` | unit、integration 与 smoke 测试 |
| `tests-template/` | 模板自身契约测试，不进入目标业务项目 |
| `docs/` | 使用指南、项目规范、DBA 输入与文档索引 |
| `scripts/` | OpenAPI 导出、配置检查与发布脚本 |
| `scripts/windows/` | Windows PowerShell 入口，先读 [scripts/windows/README.md](scripts/windows/README.md) |

README 面向使用入门，AGENTS 规定协作与修改规则，标准文档记录设计约束，代码与测试决定现行行为。

## 3. 架构与配置契约

- 环境只允许 `local`、`test`、`production`。
- 服务默认端口 `15012`（`SERVER_PORT`）；业务 API 前缀 `APP_API_PREFIX` 默认 `/api`，健康检查与 Prometheus 指标不挂业务前缀。
- 分层固定为 `API -> AppState -> Repository/Service -> Database`；`src/app/bootstrap/` 是唯一 Composition Root，共享 Engine、Session factory、Repository 与 Scheduler 仅在此创建并注入，禁止在路由中直接创建数据库连接。
- 稳定复杂查询按 [SQL Mapper 约定](docs/standards/sql-mapper.md) 外置到 `src/app/sql/`，由 Repository 调用；简单查询继续使用 SQLAlchemy 表达式，不为外置而外置。

## 4. 数据库边界

- 业务请求通过共享 Engine 读写既有数据库对象。禁止自动建库、创建数据库账号、接管无归属旧库或自动修复业务数据。PostgreSQL 主库仅允许受控迁移入口核对归属后，由 Alembic 持锁执行经审核的版本化修订：开发专库确认后默认 `auto`，测试与生产默认 `validate`，独立迁移与显式 `auto` 共用当前环境的应用账号；首管开通通过单独受控命令执行。安装、构建、离线检查、探针、打包与默认测试均不写库。
- Oracle 及手工脚本由外部 DBA 执行，输入文件位于 `docs/database/`；严禁把这些 SQL 接入启动钩子、安装脚本、默认测试或发布脚本。
- 业务 API 的数据写入必须来自明确授权的请求，并经过事务、权限与审计设计。

## 5. 脚本与依赖

- Linux 使用 `bash service.sh`，Windows 使用 `.\service.ps1`（先读 [Windows 指南](scripts/windows/README.md)），两端统一提供 `install`、`run`、`start`、`stop`、`restart`、`status`、`logs`、`build`、`verify`、`clean` 子命令。
- 人工启停本地服务使用 `bash service.sh start local`、`bash service.sh start test` 与 `bash service.sh stop`。禁止直接运行 `uvicorn`、`kill`、`pkill` 或 `killall` 管理项目服务，不得绕过 PID 身份校验（测试框架为临时端口拉起的隔离子进程除外）。
- Windows 虚拟环境固定 `.venv-windows/`，Linux 固定 `.venv/`，两套环境独立安装维护，不跨系统复制虚拟环境或缓存；Windows 进程状态保存在 `.runtime/windows/`。
- 依赖以 `uv.lock` 为唯一版本事实。增改依赖须先改 `pyproject.toml`，同步 `uv.lock` 后通过安装脚本重装；不绕过安装校验，不修改全局源，也不为换源升级版本。`bash service.sh verify` 会校验锁文件与当前虚拟环境一致。
- 正式发布按 [交付说明](docs/delivery.md) 使用 `scripts/release.py`；未经授权不得连接远程服务器、生产数据库、容器或外部发布目录。

## 6. AI 修改流程

1. 明确业务目标、API、数据、错误码、权限与验收标准；信息不足时先列出假设。
2. 搜索现有参考实现，复用工程约定，不照搬示例业务语义。
3. 行为变更先补测试，再做最小实现。
4. 接口变化保持与 [应用认证契约](../standards/auth-contract.md) 和 OpenAPI 一致；认证契约变更须先同步契约文档与两侧 OpenAPI 快照，先红后绿。
5. 运行与范围匹配的验证，并如实报告未运行项与原因。
6. 启停、安装、清理和构建统一通过项目脚本执行。

不要为假想的未来需求预建空目录、空接口或通用 CRUD，也不要自行猜测业务字段、权限规则或数据库结构。

## 7. 验证矩阵

| 改动范围 | 最低验证 |
| --- | --- |
| 文档 | 检查相对链接、锚点、旧路径引用与复制边界 |
| 模板维护 | 在工程根使用项目虚拟环境运行 `python -m pytest tests-template -q`，覆盖目录契约与 Agent 共用向量 |
| 业务代码或配置 | 在本目录运行 `bash service.sh verify`（Windows 为 `.\service.ps1 verify`） |
| 认证接口 | 契约测试覆盖 `login`、`me`、`logout`、`password` 及错误形态 |

验证失败必须修复根因，严禁删除测试或放宽约束制造通过结果。

## 8. 完成标准

- README、AGENTS、标准文档、脚本与测试描述同一套目录、端口与环境事实。
- 示例数据保持清晰可辨，不写成真实业务默认值。
- 未引入未经授权的自动建库或数据库变更。
- 本地服务仅通过 `bash service.sh start` / `bash service.sh stop` 管理，未绕过依赖锁校验。
- 必要验证通过；未执行的联网安装、真实数据库或容器集成测试明确列出。
- 最终交付说明包含变更摘要、关键文件、验证结果、未验证项与剩余风险。

跨项目通用要求查阅 [公共规范库](../standards/README.md)；本项目自己的初始化契约、框架/业务规范和契约测试在本项目内维护。

## 项目环境 v2

配置变更须同步维护 `startup.json` 的框架或业务输入、中文 `.env.example` 与回归测试。仓库只提交公开样例，忽略三套私有环境文件、`.startup/` 和运行状态目录。命令与进程须保持同一 `APP_ENV`，外部配置文件仅由本组件进程通过 `APP_ENV_FILE` 指定。配置按“进程显式值 > 选定环境文件 > 声明安全默认值”优先级生效。禁止向构建产物、日志、浏览器和交付包传入私有配置。
