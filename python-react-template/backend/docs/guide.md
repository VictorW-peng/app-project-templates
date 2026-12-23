# Python React Template 后端

本目录是 FastAPI 企业应用脚手架源码，包含配置、PostgreSQL/Oracle、调度、
日志、指标、健康检查以及认证、RBAC 和系统管理链路。
数据库开发必须遵循
[`PostgreSQL 数据库使用规范 v1.1`](../../../standards/database/postgresql-database-standard-v1.1.md)。
双数据库代码还必须遵循
[`PostgreSQL 与 Oracle 数据库兼容标准`](standards/database-compatibility-standard.md)。

## 1. 架构与目录

```text
src/app/
├── api/             HTTP 路由、schema 和错误映射
├── bootstrap/       唯一 Composition Root 和 AppState
├── core/            配置与应用生命周期
├── db/              Engine、Session 和 ORM 模型
├── sql/             按语句名组织的外部 SQL 文件
├── system/          登录、会话、用户、角色和权限服务
├── repositories/    数据访问层
├── scheduler/       APScheduler 封装
└── observability/   日志、HTTP 指标和 Prometheus
tests/               unit、integration 和 smoke 测试
```

依赖方向固定为 `API -> AppState -> Repository/Service -> Database`。共享
Engine、Session factory、Repository 和 Scheduler 只在 `bootstrap/` 创建并注入。

复杂查询可以使用 `db/sql_mapper.py` 将 SQL 独立放在 `src/app/sql/`，通过
`-- name: system.user.list` 注册语句名，再由 Repository 调用 `fetch_all`、`fetch_one` 或
`execute`。值参数使用 `:param` 绑定，Mapper 不管理事务；完整约定见
[`SQL Mapper 约定`](standards/sql-mapper.md)。简单查询继续使用 SQLAlchemy 表达式，避免为了外置
SQL 而引入不必要的动态模板。

## 2. 环境与配置

环境只允许 `local`、`test` 和 `production`：

- `.env.local`：已跟踪的非敏感本地开发默认值；真实数据库连接通过进程或 IDE 环境变量覆盖。
- `.env.production`：生产构建的非敏感默认值。
- `build.env`：`build.sh` 和 `publish.sh` 的默认构建环境与依赖交付模式。

生产运行所需的真实配置由仓库外的交付项目或目标运行环境注入。本源码仓库不规定其
文件名和目录，也不保存真实凭据。

配置按 `app`、`server`、`database`、`scheduler`、`observability` 分组，环境变量
使用双下划线映射嵌套字段，例如 `APP__API_PREFIX`、`SERVER__PORT` 和
`DATABASE__URL`。数据库支持以下两种显式 URL：

```dotenv
# PostgreSQL（默认）
DATABASE__URL=postgresql+psycopg://appuser:replace-me@localhost:5432/app_service_platform_local
DATABASE__SCHEMA=app

# Oracle 12.1+，python-oracledb Thin 模式
DATABASE__URL=oracle+oracledb://appuser:replace-me@localhost:1521/?service_name=FREEPDB1
DATABASE__SCHEMA=appuser
```

Oracle 用户和 tablespace 由 DBA 预先创建。框架不包含数据库结构迁移功能，数据库对象
及其变更由外部 DBA/SQL 交付流程负责。密码、Token、
钱包和真实数据库连接不得提交。

系统管理依赖的表、索引、软删除约定和 PostgreSQL/Oracle 差异见
[`系统管理数据库契约`](database/system-management-schema-contract.md)。
可供 DBA 审核执行的初始化结构脚本和种子模板见
[`数据库初始化目录`](database/README.md)。这些 SQL 不会被应用、安装、启动、构建或发布脚本自动执行。

## 3. HTTP 契约

| 路径 | 用途 |
| --- | --- |
| `/api/demo/states` | 可替换的 CRUD 参考链路 |
| `/api/auth/login` | 登录并创建服务端会话 |
| `/api/auth/me` | 获取当前用户和权限 |
| `/api/auth/logout` | 撤销当前会话 |
| `/api/system/users` | 用户查询与增删改 |
| `/api/system/roles` | 角色查询与增删改 |
| `/api/system/departments` | 部门树查询与增删改 |
| `/api/system/menus` | 菜单和按钮权限树查询与增删改 |
| `/health/liveness` | 进程存活检查 |
| `/health/readiness` | 使用共享 Engine 检查数据库 |
| `/metrics` | Prometheus 指标，可通过配置调整 |
| `/internal/*` | 内部运维接口 |
| `/docs` | OpenAPI 界面 |

业务 API 前缀由 `APP__API_PREFIX` 控制，默认为 `/api`。只有外部运行环境设置
`APP__STATIC_DIR` 时，后端才会托管前端静态文件和 SPA 回退；本地开发不需要设置。

前端类型所用的 OpenAPI 文件必须从真实应用装配入口生成，不手工维护：

```bash
uv run python scripts/export_openapi.py --output ../frontend/openapi/openapi.json
```

日常开发从前端执行 `npm run api:sync` 即可同时完成导出和 TypeScript 类型生成；
`npm run api:check` 会检查已提交契约是否与当前后端路由一致。

## 4. 本地安装与启停

需要 Python 3.13 和 uv。依赖源继承机器、用户或环境变量配置，脚本不写死
公共源或私仓地址。

```bash
cd backend
bash ./install.sh
bash ./start.sh local
```

`install.sh` 从 `uv.lock` 导出锁定版本和 SHA256 哈希，使用机器当前配置的公网源或
内网镜像创建 `.venv/`，并记录锁文件摘要；因此锁文件不会绑定部署机的镜像地址。
`start.sh` 只允许 `local`，当虚拟环境缺失或锁文件已变化时会要求重新执行
`install.sh`。PID
和日志位于 `.runtime/dev.pid` 和 `.runtime/dev.log`。

`start.sh` 不创建或修改数据库结构。启动前必须由外部 DBA/SQL 交付流程准备与当前
ORM 兼容的数据库对象。停止服务使用 `bash ./stop.sh`。

## 5. 检查与测试

```bash
bash ./verify.sh
```

`verify.sh` 会检查 `pyproject.toml` 的运行及开发依赖是否与 `uv.lock` 元数据一致，
并检查 `.venv/` 的安装摘要；已过期时会报错，不会静默改写。校验不比较依赖镜像
地址，随后使用已安装的环境执行 Ruff 和 Pytest。

## 6. 构建与发布

`build.env` 当前默认为：

```dotenv
BACKEND_BUILD_ENVIRONMENT=production
BACKEND_DEPENDENCY_MODE=wheels
```

- `wheels`：产物包含锁定的 `requirements.txt`，并附带 Linux `amd64` / Python 3.13 的 `wheels/`；离线 Docker 交付使用此模式。
- `index`：产物只包含 `requirements.txt`，不附带 wheels；安装机必须能访问已配置的 Python 依赖源。

`BACKEND_BUILD_ENVIRONMENT` 支持 `local`、`test` 和 `production`。临时切换构建或发布环境无需修改 `build.env`：

```bash
bash ./build.sh local
bash ./publish.sh --environment local --deploy-root /绝对/交付目录
```

```bash
bash ./build.sh
bash ./publish.sh --deploy-root /绝对/交付目录
```

`build.sh` 只检查已安装依赖与锁文件的一致性，再生成 `dist/`、`BUILD_ENV`、`DEPENDENCY_MODE`
和 `MANIFEST.sha256`；构建不执行 Ruff/pytest，也不复制测试目录。完整源码中的测试用 `verify.sh` 单独运行。`publish.sh` 会校验产物，再通过暂存、备份和切换发布到
显式指定的 `${DEPLOY_ROOT}/backend`。

源码仓库不猜测交付项目的位置。每次发布都必须使用以下任意一种方式指定安全的绝对路径：

```bash
DEPLOY_ROOT=/绝对/交付目录 bash ./publish.sh
bash ./publish.sh --deploy-root /绝对/交付目录
```

部署目录或服务器路径变化时只调整调用参数，不要把具体机器路径写回源码脚本。

## 7. 清理

```bash
bash ./stop.sh
bash ./clean.sh
```

`clean.sh` 删除 `.venv/`、`dist/`、`.runtime/`、字节码、覆盖率和检查缓存，
保留源码、环境文件和已发布目录。清理后再次本地启动必须先运行
`install.sh`。

## 8. 生产运行边界

生产程序不使用本目录的 `start.sh production`。服务管理、运行配置、Docker 和离线安装由
独立交付项目负责；本仓库只生成经过校验的后端发布产物。

## 两栈整合后的交付（2026-10-18）

在本目录使用 `bash ./build.sh production` 或 `bash ./build.sh test` 构建 Python 后端，产物位于 dist/，前端在自己的目录构建。`build.sh` 使用所选环境的标准 `.env.<环境>` 准备 dist/.env；标准文件只含默认值和占位值，真实凭据由目标运行环境注入，本机覆盖不入包。配置变化同步三份标准文件。保留原 publish.sh，发布目标必须显式指定，未授权不得发布外部目录。

`verify.sh` 在项目虚拟环境 PATH 下执行工具及测试子进程，避免调用宿主机其他 Python。Windows 共享盘不支持 Linux 符号链接时，应在本机 Linux 原生目录安装、验证和构建；不要复制已有 .venv。生产 wheels 仍沿用原版 Linux AMD64 / CPython 3.13 目标。
