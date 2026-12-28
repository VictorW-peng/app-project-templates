# Python 后端模板协作规则

本文件是 python-backend-template 的专项协作契约。在维护仓库内使用时遵循仓库根 AGENTS.md；复制为独立项目后，作为本项目的根契约。修改具体范围前，继续读取目标目录最近的 AGENTS.md。

本模板是 FastAPI 认证与业务后端的源码脚手架，不是已完成业务定制的正式系统。示例名称、地址、账号和数据都是模板值，不是真实业务配置。

## 1. 开始前准备

- Python 通用写法遵循 [Python 通用开发规范](../standards/python/python-development-standard.md)；数据库结构与 SQL 遵循 [PostgreSQL 数据库使用规范 v1.1](../standards/database/postgresql-database-standard-v1.1.md)。
- 数据库兼容边界遵循 [PostgreSQL 与 Oracle 数据库兼容标准](docs/standards/database-compatibility-standard.md)；外置 SQL 遵循 [SQL Mapper 约定](docs/standards/sql-mapper.md)。
- 认证接口以 [应用认证契约](../standards/auth-contract.md) 为准。本模板实现 `/api/auth/*` 四个端点，分别为 `POST /api/auth/login`、`GET /api/auth/me`、`POST /api/auth/logout`、`PUT /api/auth/password`。
- 维护或派生模板先读 [`docs/docs/template-initialization.md`](docs/docs/template-initialization.md)；开发业务功能先读 [`docs/docs/development.md`](docs/docs/development.md)。
- 修改前运行 `git status --short`，保留维护者已有改动；先搜索现有模块、配置、接口和测试，确认真实行为后再修改。
- Windows 开发使用 PowerShell 7、Python 3.13 和 uv；Linux 构建使用 Bash。依赖源按机器既有配置，脚本不固定公共或内部源。

## 2. 仓库地图

| 路径 | 职责 |
| --- | --- |
| `src/app/` | FastAPI 应用源码 |
| `tests/` | unit、integration、smoke 测试 |
| `tests-template/` | 模板自身契约测试，不进入目标业务项目 |
| `docs/` | 使用指南、项目规范、DBA 输入与文档索引 |
| `scripts/` | OpenAPI 导出等开发脚本 |
| `scripts/windows/` | Windows PowerShell 入口，先读 [scripts/windows/README.md](scripts/windows/README.md) |

README 解释使用方式，AGENTS 规定修改方式，标准文档记录设计约束，代码和测试决定当前行为。不要维护相互冲突的第二套说明。

## 3. 架构与配置契约

- 环境只有 local、test、production，对应 `.env.local`、`.env.test`、`.env.production` 三份可直接提交的非敏感配置；真实密码、Token、数据库连接和证书只在目标运行环境注入，本机覆盖 `.env.<环境>.local`、`.env.private` 保持 Git 忽略且不入包。
- 配置按 app / server / database / scheduler / observability 分组，环境变量用双下划线映射嵌套字段，例如 `APP__ENV`、`APP__SERVICE_NAME`、`APP__API_PREFIX`、`SERVER__PORT`、`DATABASE__URL`；每个变量的用途、单位与默认策略见各 `.env.<环境>` 文件内的中文注释。
- 服务端口固定 15012（`SERVER__PORT`）；业务 API 前缀 `APP__API_PREFIX` 默认 `/api`，健康检查、指标不挂业务前缀。
- 分层固定为 `API -> AppState -> Repository/Service -> Database`；`src/app/bootstrap/` 是唯一 Composition Root，共享 Engine、Session factory、Repository 和 Scheduler 只在这里创建并注入，不在路由中创建数据库连接。
- 稳定查询按 [SQL Mapper 约定](docs/standards/sql-mapper.md) 外置到 `src/app/sql/`，由 Repository 调用；简单查询继续使用 SQLAlchemy 表达式，不为外置而外置。

## 4. 数据库边界

- 业务请求通过共享 Engine 读写既有数据库对象。禁止自动建库、创建数据库账号、接管旧库、清理或修复业务数据。新版项目仅允许受控入口在核对 PostgreSQL 归属后由 Alembic 持锁执行经审核的版本化修订。测试与生产默认 validate，生产独立迁移或显式 auto 用短时独立身份，运行账号无 DDL 权限。首管开通走单独受控命令。安装、构建、检查、探针、打包和默认测试不写库。
- Oracle 和既有手工脚本继续由 DBA 执行，输入位于 `docs/database/`；不得把这些 SQL 接入启动钩子、安装脚本、测试默认流程或发布脚本。
- 业务 API 的数据写入必须来自明确授权的请求，并经过事务、权限和审计设计。

## 5. 脚本与依赖

- Linux 使用 `bash service.sh`，Windows 使用 `.\service.ps1`，先读 [Windows 指南](scripts/windows/README.md)。两端以 install、run、start、stop、restart、status、logs、build、verify、clean 作为子命令。
- 手工启停本地服务使用 `bash service.sh start local`、`bash service.sh start test` 和 `bash service.sh stop`。禁止直接运行 `uvicorn`、`kill`、`pkill` 或 `killall` 管理项目服务，不绕过 PID 身份校验；测试框架为临时端口拉起的隔离子进程除外。
- Windows 虚拟环境固定 `.venv-windows/`，Linux 为 `.venv/`；两者分别安装维护，不跨系统复制虚拟环境或运行缓存。Windows 进程状态在 `.runtime/windows/`。
- 依赖以 `uv.lock` 为唯一版本事实。变更依赖必须先改 `pyproject.toml`，再同步 `uv.lock` 并用安装脚本重装；不得绕过安装记录校验，不修改全局源、不为换源升级版本。`bash service.sh verify` 校验锁与已安装环境一致，过期即报错。
- 正式发布按 [交付说明](docs/delivery.md) 使用 `scripts/release.py`；未经授权不连接远程服务器、生产数据库、容器或外部发布目录。

## 6. AI 修改流程

1. 明确业务目标、API、数据、错误、权限和验收标准；信息不足时列出假设。
2. 搜索现有参考实现，复用项目约定，不复制示例业务语义。
3. 行为变化先补测试，再做满足需求的最小实现。
4. 接口变化保持与 [应用认证契约](../standards/auth-contract.md) 和 OpenAPI 一致；认证契约变化先同步契约文档与两侧 OpenAPI 快照，契约测试先红后绿。
5. 运行与范围匹配的验证，并报告未运行项和原因。
6. 清理缓存与临时构建产物；启停、安装和清理只能调用项目脚本。

不要为未来能力预建空目录、空接口或通用 CRUD；不要猜测业务字段、权限规则和数据库结构。

## 7. 验证矩阵

| 改动范围 | 最低验证 |
| --- | --- |
| 文档或模板边界 | 检查链接与旧路径引用，运行 `uv run pytest tests-template -q` |
| 业务代码或配置 | 在本目录运行 `bash service.sh verify`；Windows 运行 `.\service.ps1 verify` |
| 认证接口 | 契约测试覆盖 login、me、logout、password 及错误形态 |

验证失败必须修复根因，不删除测试或放宽约束制造通过结果。

## 8. 完成标准

- README、AGENTS、标准、脚本和测试使用同一套目录、端口与环境事实。
- 示例数据保持可识别的示例，没有被写成真实业务默认值。
- 未自动修改数据库结构或执行未经授权的数据库变更。
- 本地服务只通过 `bash service.sh start` / `bash service.sh stop` 管理，未绕过依赖锁校验。
- 必要验证通过；未执行的联网安装、真实数据库或容器集成测试明确列出。
- 最终说明包含变更摘要、关键文件、验证结果、未验证项和剩余风险。

跨项目通用要求查阅 [公共规范库](../standards/README.md)；本项目自己的初始化契约、框架/业务规范和契约测试在本项目内维护。
