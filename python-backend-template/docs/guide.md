# Python 后端模板使用指南

本目录是 FastAPI 后端模板源码，包含配置、PostgreSQL/Oracle、调度、
日志、指标、健康检查以及认证会话链路和运行时状态参考。
数据库开发必须遵循
[`PostgreSQL 数据库使用规范 v1.1`](../../standards/database/postgresql-database-standard-v1.1.md)。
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
├── system/          认证、会话与用户权限服务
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
- `.env.test` 用于测试。原生包的依赖交付方式由 `build.env` 指定。

生产运行所需的真实配置由仓库外的交付项目或目标运行环境注入。本源码仓库不规定其
文件名和目录，也不保存真实凭据。

配置按 `app`、`server`、`database`、`scheduler`、`observability` 分组，环境变量
使用双下划线映射嵌套字段，例如 `APP__API_PREFIX`、`SERVER__PORT` 和
`DATABASE__URL`。数据库支持以下两种显式 URL：

```dotenv
# PostgreSQL（默认）
DATABASE__URL=postgresql+psycopg://appuser:replace-me@localhost:5432/python_backend_template_local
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
| `/api/auth/captcha` | 登录前查询是否需要验证码 |
| `/api/auth/login` | 登录并返回访问令牌 |
| `/api/auth/me` | 获取当前用户、角色与权限 |
| `/api/auth/logout` | 撤销当前令牌 |
| `/api/auth/password` | 修改当前用户密码 |
| `/api/demo/states` | 可替换的运行时状态参考链路 |
| `/health/liveness` | 进程存活检查 |
| `/health/readiness` | 使用共享 Engine 检查数据库 |
| `/metrics` | Prometheus 指标，可通过配置调整 |
| `/internal/*` | 内部运维接口 |
| `/docs` | OpenAPI 界面 |

业务 API 前缀由 `APP__API_PREFIX` 控制，默认为 `/api`。只有外部运行环境设置
`APP__STATIC_DIR` 时，后端才会托管前端静态文件和 SPA 回退；本地开发不需要设置。

契约基线必须从真实应用装配入口生成，不手工维护：

```bash
uv run python scripts/export_openapi.py --output <输出路径>
```

认证契约变化需同步仓库根 [`standards/auth-contract.md`](../../standards/auth-contract.md)
与相关 OpenAPI 基线，契约测试先红后绿。

## 4. 安装、验证与启停

Linux 需要 Python 3.13、uv、Bash、flock、setsid、ps、curl 和可读的 /proc。Windows 原生使用 [PowerShell 指南](../scripts/windows/README.md) 的 `.\service.ps1` 和 .venv-windows/。Linux 使用 .venv/，两套环境分别安装。Windows 挂载盘不支持 Linux 链接时，使用独立 Linux 目录。

```bash
bash service.sh install
bash service.sh verify
bash service.sh run local
# 结束前台调试，再进行后台操作
bash service.sh start test
bash service.sh status
bash service.sh logs
# Ctrl+C 退出日志跟随后继续
bash service.sh restart local
bash service.sh stop
```

安装从锁定依赖导出带哈希的需求并按受控源同步。verify 检查安装记录和依赖声明，再运行 Ruff、pytest 和对应平台控制器契约。模板维护时还会单独运行 tests-template。clean 只清理构建和检查输出，保留依赖、运行记录、日志和配置。

环境由命令选择，APP__ENV 冲突时拒绝启动。配置依次优先使用进程变量、.env.<环境>.local、.env.private 和标准文件，应用不会读取工作目录的裸 .env。数据库连接需由有权限的运行环境提供。启动成功以实际监听进程的 /health/readiness 返回 200 为准。数据库不可用时 /health/liveness 仍表示进程存活，就绪接口返回 503。失败时检查日志与进程记录，不手工杀进程。

升级后首次使用先执行 install。安装在本机虚拟环境内保留受控依赖输入的副本，后续逐项比对。Linux 需要 cmp。旧版安装回执不再使用。

## 5. 原生构建与运行

```bash
bash service.sh build production
BACKEND_DEPENDENCY_MODE=index bash service.sh build test
```

build 默认 production，检查依赖状态后生成 dist/，不运行测试。产物含源码、锁、对应的标准配置、Linux 入口和 requirements.txt，排除 DBA 输入、测试和私有覆盖文件。

- build.env 默认 wheels。构建机另需自带 pip 的 Python 3.13，Windows 使用 PATH 中的基础解释器，Linux 可用 PYTHON_BIN 指定。目标为 Linux x86_64 和 CPython 3.13，安装只从包内 wheels/ 获取锁定依赖。离线目标须预装 Python、uv 和上述系统工具。
- index 只附带锁定需求，安装需连接已配置的依赖源。进程中的 BACKEND_DEPENDENCY_MODE 优先。

从源码或生产原生包执行下列命令。源码安装需要依赖源。check 校验配置、依赖和数据库驱动，不连接数据库或启动调度器。前台运行和后台启动二选一。

```bash
bash service.sh install production
bash service.sh check production
bash service.sh run production
# 也可使用 bash service.sh start production
```

## 6. 容器与发布

本地执行 `docker build -t python-backend:local .`。镜像按 uv.lock 安装运行依赖，不依赖宿主机的 dist/ 或 wheels/。启动前注入 DATABASE__URL，Oracle 同时配置 DATABASE__SCHEMA。使用 `docker compose run --rm --no-deps app python scripts/check_config.py production` 预检，再执行 `docker compose up -d --build`。容器监听 0.0.0.0:15012，默认只向宿主回环地址映射。

生产不启用自动重载。多实例部署前确定唯一的调度任务执行实例，其他实例注入 SCHEDULER__ENABLED=false。本地 Compose 默认关闭调度。正式发布按 [交付说明](delivery.md) 从标签生成原生包或镜像。迁移前用原版本脚本确认并停止旧实例，保留旧程序和配置。核对外部目录复制任务并切换到版本化交付物，禁止直接覆盖运行目录或修改业务数据。
