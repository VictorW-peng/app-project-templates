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

配置按 `app`、`server`、`auth`、`database`、`scheduler`、`observability` 分组，环境变量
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

新版 PostgreSQL 由[受控入口](startup.md)执行审阅后的修订。Oracle 用户、tablespace 和结构变更仍由外部 DBA/SQL 流程负责。密码、Token、
钱包和真实数据库连接不得提交。

系统管理依赖的表、索引、软删除约定和 PostgreSQL/Oracle 差异见
[`系统管理数据库契约`](database/system-management-schema-contract.md)。
可供 DBA 审核执行的初始化结构脚本和种子模板见
[`数据库初始化目录`](database/README.md)。这些 SQL 不会被应用、安装、启动、构建或发布脚本自动执行。

## 3. HTTP 契约

| 路径 | 用途 |
| --- | --- |
| `POST /api/auth/login` | 用账号和密码登录，签发网页 Cookie 或 API Bearer |
| `GET /api/auth/me` | 获取当前用户、角色与权限 |
| `POST /api/auth/logout` | 撤销当前令牌 |
| `PUT /api/auth/password` | 修改当前用户密码 |
| `GET/POST /api/admin/members` | 成员列表、开通成员（必选角色） |
| `GET /api/admin/members/role-options` | 分页获取可分配角色 |
| `PUT /api/admin/members/{id}/roles`、`/status` | 整组替换角色、启停成员 |
| `GET/POST /api/admin/roles` | 角色列表、创建普通角色 |
| `GET /api/admin/permissions`、`PUT /api/admin/roles/{id}/permissions` | 可配置业务权限、整组替换权限 |
| `GET /api/business/example` | 按 `business:example:query` 校验只读台账 |
| `/api/demo/states` | 可替换的运行时状态参考链路 |
| `/health/liveness` | 进程存活检查 |
| `/health/readiness` | 使用共享 Engine 检查数据库 |
| `/metrics` | Prometheus 指标，可通过配置调整 |
| `/internal/*` | 内部运维接口 |
| `/docs` | OpenAPI 界面 |

登录 JSON 只接受两个必填字段，`username` 为 1–64 个字符，`password` 非全空白、8–256 个字符且最多 72 个 UTF-8 字节。输入无效或多余返回 400 `invalid_request`，错密或停用账号返回 401 `invalid_credentials`。有效账号连续错密 5 次后锁定 10 分钟，锁定期间返回 403 `account_locked`。登录成功清零。

网页登录与 Cookie 写请求须有单一精确 Origin 和 `X-App-Client: browser`。登录与 me 只返回 `user` 和 `expires_in`（剩余整秒）。API 登录不传 Origin、网页标记和应用 Cookie，另得 `access_token` 和 `token_type`（Bearer），后续传 `Authorization: Bearer <token>`。两种登录均不传 Authorization。混合凭据拒绝。退出和改密成功返回 204。停用撤销所有登录，启用后需重登。

| 设置 | 取值 |
| --- | --- |
| `AUTH__EXPIRE_MINUTES` | 新登录的固定期限，默认 4320 分钟。恢复和改权不延长，剩余不足一秒视为失效。 |
| `AUTH__COOKIE_PERSISTENT` | 默认 true。共享终端设 false 省略持久化时间，交接仍须主动退出。 |
| `AUTH__COOKIE_PATH` | 浏览器所见 API 前缀，默认 `/api`。主机 Cookie 名由 `app_session_`、服务名、下划线、环境组成，HttpOnly、SameSite=Lax，生产启用 Secure。 |
| `AUTH__WEB_ORIGINS` | 英文逗号分隔的精确来源。local/test 默认允许 15010 的 localhost 和 127.0.0.1。生产须由环境注入 HTTPS 来源，缺失拒绝启动。 |

管理列表按 id 升序，`pageNum`、`pageSize` 默认 1、10，每页最多 100 项。新账号和显示名、角色名称均为 1–30 字符。仅首管可分配成员管理、角色管理两种只读角色。内置 admin 不可分配，禁止修改本人或首管的角色与状态。普通角色可获授台账查看权，开启助手后还可选择使用助手。角色与权限的整组替换可传空数组清空。服务端逐次检查权限，撤权立即影响下一次请求。

管理操作的目标路径仅接受正整数字符串。退出必须使用空正文。携带 Origin 时须单一且精确匹配，纯 API 请求可省略。

管理与台账成功返回 `code,msg,data` 或 `code,msg,rows,total`。失败返回 `code,msg,errorCode`，code 等于 HTTP 状态。认证错误沿用 `error.code/message/details`。排查用 `X-Request-ID` 关联审计，勿发送敏感值。

业务 API 前缀由 `APP__API_PREFIX` 控制，默认为 `/api`。只有外部运行环境设置
`APP__STATIC_DIR` 时，后端才会托管前端静态文件和 SPA 回退；本地开发不需要设置。

### 按需接入芯境

默认 `AUTH_LOGIN_MODE=local` 不挂首跳或关联操作。选装时先按[双库说明](database/README.md#芯境选配)完成增量与首管确认。将部署模式固定为 `xinjing`。local 保留本地登录，test 和 production 仅放行 `XJ_LOCAL_MEMBER_IDS` 中有本地口令的成员（逗号分隔 ID，默认空），网页、Bearer 和改密同限。主动关闭 `XJ_ENTRY_ENABLED` 仍保留限制和成员管理。

启用 `XJ_ENTRY_ENABLED=true` 前，按应用和环境绑定 `XJ_PUBLIC_KEY_FILE`（只读 RSA 公钥 PEM，至少 2048 位）、`XJ_KID`、`XJ_AUDIENCE` 和 `XJ_RESOURCE_CODE`。容器部署需从运行环境传入模式与这些值，在容器内只读挂载公钥。配置缺失或公钥不可用时拒绝启动。签名私钥不得交给应用。更新后从锁文件重新 install。

- 新标签导航到站点基址下的 `api/xinjing/entry`。仅接受一个 `xj_token`（最多 8192 字符），本机校验 RS256、类型、签发方、受众、资源、时间及主体。代理剥离站点前缀，`/tools/` 配置 `AUTH__COOKIE_PATH=/tools/api`。入口从首个代理起禁记查询串、原始 URL 和凭据，禁用预取与缓存，留至少 16 KiB 的请求行和常规请求头空间。上游故障转向固定 `login#xj-error`，避免带查询回退到前端。所有落地页使用 no-store 和 no-referrer。
- `XJ_FIRST_VISIT=pending` 仅登记。管理员在成员页核实完整主体后，提交 `pending_id`、`expected_sub` 与新成员的显示名和普通角色，或提交同一身份与已有本地成员 ID。错配或重复关联返回 409。预关联改传 `sub`。`prelinked` 拒绝陌生主体且不登记。`base_role` 仅为未关联人员一次性授予 `XJ_BASE_ROLE_KEY` 指定的有效普通角色。接入时新本地账号禁用 `xj-` 前缀。
- 再次获准进入时先撤旧次，再签发原应用 Cookie，303 跳转到 `app#xj-entered`。未获准时保留旧次，进入隔离的 `login#xj-pending`、`#xj-denied`、`#xj-disabled` 或 `#xj-error`。页面不恢复旧登录。纯芯境成员不能验密或改密。已有成员关联不改变原授权、数据和会话归属。

首跳和预关联的 `sub` 按[模板存储边界](database/README.md#芯境选配)限制为 1–1024 个 UTF-8 字节，无 NUL 和首尾空白。非法主体首跳落到 `#xj-error`，预关联返回 400，均不登记。`expected_sub` 与锁定的待授权主体按原文精确比对，不修剪、不截断，错配返回 409。

### 按需接入助手

默认 `AGENT_BRIDGE_ENABLED=false`，关闭时没有内部路由或助手目录项。选用助手时按[服务间契约](../../standards/agent-access-v1.md)配置。先由 DBA 核对[首建或追加输入](database/README.md)，再启用。

- 应用端设置 `AGENT_BRIDGE_ENABLED=true`，`AGENT_BRIDGE_APP_ID` 等于显式 `AGENT_ID`。双方按应用和环境独立注入 `AGENT_BRIDGE_TOKEN`，禁止复用其他密钥。缺少绑定或令牌时拒绝启用。Agent 先检查内部目标所属运行域，适配层仅发送部署指定值，用户、模型和业务参数均不能覆盖。
- Agent 的 `APP_ENV` 与 `APP__ENV` 一致，`AGENT_BRIDGE_COOKIE_NAME` 等于 `app_session_<APP__SERVICE_NAME>_<APP__ENV>`，`AGENT_BRIDGE_BASE_URL` 为固定后端源（本机 15012）。生产只走受控内网 HTTPS。站点根路径和子路径均优先代理助手，隔离内部路径、服务头与 MCP，关闭缓存和重定向。
- 内部只接收 `POST /api/internal/agent/v1/` 下的 `resolve`、`decide`、`tooling/in-use`，不在 OpenAPI 中公开。首次按原方法和单一凭据解析，之后仅按原登录引用重查成员和当前授权。助手需 `business:agent:use`，复用和取数还需 `business:example:query`。只返回在用工装的编号和名称。不可核验时返回 503，不交付数据。

### 导出与联验

向 React 交付应用契约时，从后端工程根用已安装的环境执行下列命令，将输出放入本次独立临时目录。

```bash
uv run python scripts/export_openapi.py --scope application --output <输出路径>
uv run python scripts/export_openapi.py --scope xinjing --output <选配输出路径>
```

选配文件从真实路由单独导出两条路径、三个操作，无需公钥或数据库。首跳使用浏览器导航，前端 API 类型只需成员页的 GET/POST。

Windows 使用 `.\.venv-windows\Scripts\python.exe` 替代 `uv run python`。应用模式只导出 12 条路径、14 个操作，server 为 `/api`。在派生前端显式将 `OPENAPI_SOURCE` 设为该文件绝对路径，再执行 `npm run api:sync` 与 `npm run api:check`。省略 scope 导出全量文档，包含本地演示等额外路由。契约变化先同步 [公共认证契约](../../standards/auth-contract.md)并先写失败测试。

本机联验前由 DBA 准备专用环境并注入连接，前端 `API_PROXY_TARGET=http://127.0.0.1:15012`。在后端和前端各自目录依次用 `.\service.ps1 start local`，从 15010 打开网页。部署在 `/tools/` 时设 `PUBLIC_PATH=/tools/`、`AUTH__COOKIE_PATH=/tools/api`，代理将 `/tools/api` 送达后端 `/api` 并保留来源、认证标记、Cookie、Set-Cookie、Authorization 和请求 ID。核验登录、角色授权、成员访问、撤权及退出，再逆序用 `.\service.ps1 stop` 停服。

## 4. 安装、验证与启停

应用脚本与独立命令按进程环境、`.env.<环境>.local`、`.env.private`、公开环境文件的优先级读取连接。私有值按 URL 规则逐字段编码，禁止重复编码。运行 `check local` 只验证配置和依赖，不连接数据库。

Linux 需要 Python 3.13.x、uv、Bash、flock、setsid、ps、curl 和可读的 /proc。Windows 原生使用 [PowerShell 指南](../scripts/windows/README.md) 的 `.\service.ps1` 和 .venv-windows/。Linux 使用 .venv/，两套环境分别安装。Windows 挂载盘不支持 Linux 链接时，使用独立 Linux 目录。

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

初始化器生成的开发 Compose 须显式选择 `build.target: development`。由 Compose 先加载公开 `.env.local`，再读取可选的私有 `.env.local.local`。开发组合设置 `APP__ENV=local`、`SERVER__HOST=0.0.0.0` 和容器端口 15012，仅向宿主 127.0.0.1 发布。运行时覆盖 `DATABASE__URL`，使用容器可达的地址。PostgreSQL 的 `DATABASE__SCHEMA` 固定为 `app`，Oracle 按 DBA 提供的 schema 配置。按浏览器地址核对 `AUTH__WEB_ORIGINS` 和 `AUTH__COOKIE_PATH`。公开默认启用调度，不运行任务时显式设置 `SCHEDULER__ENABLED=false`。

开发入口拒绝空连接与公开占位口令，启动前运行 `scripts/check_config.py local`。此检查只验证配置与驱动，数据库连通性另看就绪接口。默认构建和本工程 `compose.yaml` 仍使用生产阶段 `runtime`，必须注入 HTTPS 的 `AUTH__WEB_ORIGINS` 和数据库连接。

本地执行 `docker build -t python-backend:local .`。镜像按 uv.lock 安装运行依赖，不依赖宿主机的 dist/ 或 wheels/。启动前注入 DATABASE__URL，Oracle 同时配置 DATABASE__SCHEMA。使用 `docker compose run --rm --no-deps app python scripts/check_config.py production` 预检，再执行 `docker compose up -d --build`。容器监听 0.0.0.0:15012，默认只向宿主回环地址映射。

生产不启用自动重载。多实例部署前确定唯一的调度任务执行实例，其他实例注入 SCHEDULER__ENABLED=false。本地 Compose 默认关闭调度。正式发布按 [交付说明](delivery.md) 从标签生成原生包或镜像。迁移前用原版本脚本确认并停止旧实例，保留旧程序和配置。核对外部目录复制任务并切换到版本化交付物，禁止直接覆盖运行目录或修改业务数据。
