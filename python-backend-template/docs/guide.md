# Python 后端模板使用指南

本目录是 FastAPI 应用后端源码模板，内置配置管理、PostgreSQL/Oracle 数据访问、定时调度、结构化日志、Prometheus 指标、健康检查以及认证会话链路和运行时状态参考。数据库开发遵循 [`PostgreSQL 数据库使用规范 v1.1`](../../standards/database/postgresql-database-standard-v1.1.md) 与 [`PostgreSQL 与 Oracle 数据库兼容标准`](standards/database-compatibility-standard.md)。

## 1. 架构与目录

```text
src/app/
├── api/             HTTP 路由、schema 与错误映射
├── bootstrap/       唯一 Composition Root 与 AppState
├── core/            配置与应用生命周期
├── db/              Engine、Session、ORM 模型与受控迁移资源
├── sql/             按语句名组织的外部 SQL 文件
├── system/          认证、会话、用户权限与选配接入服务
├── repositories/    数据访问层
├── scheduler/       APScheduler 封装
└── observability/   结构化日志、HTTP 指标与 Prometheus
tests/               unit、integration 与 smoke 测试
```

依赖方向固定为 `API -> AppState -> Repository/Service -> Database`。共享 Engine、Session factory、Repository 与 Scheduler 仅在 `src/app/bootstrap/` 中创建并注入。

复杂查询可通过 `db/sql_mapper.py` 将 SQL 外置到 `src/app/sql/`，以 `-- name: system.user.list` 注册语句名，由 Repository 调用 `fetch_all`、`fetch_one` 或 `execute`；值参数统一使用 `:param` 绑定，Mapper 不管理事务（完整规则见 [`SQL Mapper 约定`](standards/sql-mapper.md)）。简单查询继续使用 SQLAlchemy 表达式。

## 2. 环境与配置

环境仅允许 `local`、`test`、`production`。配置项统一在 `startup.json` 声明（开发样例见 `.env.example`），命令与进程 `APP_ENV` 须保持一致，按“进程显式值 > 当前环境私有文件 > 声明安全默认值”生效；生产环境仅读取进程注入或显式指定的 `APP_ENV_FILE`，私有文件不得提交或打包。原生包的依赖交付模式默认 `wheels`，进程变量 `BACKEND_DEPENDENCY_MODE` 优先于可选的 `build.env`。

- **PostgreSQL 连接**：使用独立字段 `DATABASE_TYPE`、`DATABASE_HOST`、`DATABASE_PORT`、`DATABASE_NAME`、`DATABASE_USERNAME`、`DATABASE_PASSWORD` 与 `DATABASE_SSL_MODE`（口令传原值，无需 URL 编码；schema 固定为 `app`）。TLS 支持 `disable`、`prefer`、`require`、`verify-ca`、`verify-full`，后两种验证模式需额外提供可读的 `DATABASE_SSL_ROOT_CERT`。
- **Oracle 连接**：设置 `DATABASE_TYPE=oracle`，并提供 `DATABASE_SERVICE_NAME` 与 `DATABASE_SCHEMA`。
- **迁移与 DBA 边界**：PostgreSQL 主库通过 [受控入口](startup.md) 执行经审核的 Alembic 修订；Oracle 用户、表空间与结构变更由外部 DBA 负责。表结构与兼容契约见 [`系统管理数据库契约`](database/system-management-schema-contract.md)，手工 DBA 脚本见 [`数据库初始化目录`](database/README.md)（不会被应用、安装、启动、构建或发布脚本自动执行）。

## 3. HTTP 契约

| 路径 | 用途 |
| --- | --- |
| `POST /api/auth/login` | 账号密码登录，网页签发 HttpOnly Cookie，API 返回 Bearer |
| `GET /api/auth/me` | 复核当前登录并返回用户、角色、权限与剩余秒数 |
| `POST /api/auth/logout` | 撤销本次登录（网页同时清除 Cookie） |
| `PUT /api/auth/password` | 校验旧密码并修改当前用户密码 |
| `GET/POST /api/admin/members` | 成员列表、开通成员（必选角色） |
| `GET /api/admin/members/role-options` | 分页获取可分配角色 |
| `PUT /api/admin/members/{id}/roles`、`/status` | 整组替换角色、启停成员 |
| `GET/POST /api/admin/roles` | 角色列表、创建普通角色 |
| `GET /api/admin/permissions`、`PUT /api/admin/roles/{id}/permissions` | 可配置业务权限、整组替换权限 |
| `GET /api/business/example` | 校验 `business:example:query` 的只读工装台账 |
| `/api/demo/states` | 运行时状态示例，仅 `local` 注册 |
| `/health/liveness` | 进程存活探针 |
| `/health/readiness` | 使用共享 Engine 校验数据库就绪 |
| `/metrics` | Prometheus 指标端点 |
| `/internal/scheduler/status` | 调度状态，仅 `local` 和 `test` 注册 |
| `/docs` | OpenAPI 交互文档 |

- **认证规则**：登录 JSON 仅接受 `username`（`1–64` 字符）与 `password`（非全空白、`8–256` 字符且不超过 `72` UTF-8 字节），多余或非法字段返回 `400 invalid_request`，错密或停用返回 `401 invalid_credentials`；有效账号连续 5 次错密均返回 `401`，随后 10 分钟锁定窗口内再次尝试才返回 `403 account_locked`，登录成功清零。网页登录与 Cookie 写请求须携带单一精确 `Origin` 与 `X-App-Client: browser`，返回 `user` 与 `expires_in`；API 登录不携带网页头/Origin/Cookie，另返回 `access_token` 与 `token_type`。两种登录均禁止传 `Authorization`，混合凭据直接拒绝。退出与改密返回 `204`；停用撤销全部登录且重新启用不恢复。

| 配置项 | 说明 |
| --- | --- |
| `AUTH_EXPIRE_MINUTES` | 新登录固定有效期，默认 `4320` 分钟（72 小时），恢复与改权均不续期 |
| `AUTH_COOKIE_PERSISTENT` | 默认 `true`；共享终端设为 `false` 省略持久化时间（交接仍须主动退出） |
| `AUTH_COOKIE_PATH` | 浏览器可见 API 前缀，默认 `/api`；Cookie 名为 `app_session_<APP_NAME>_<APP_ENV>`（`HttpOnly`、`SameSite=Lax`，生产启用 `Secure`） |
| `AUTH_WEB_ORIGINS` | 逗号分隔的精确网页源；`local` 默认允许 `15010` 的 `localhost` 与 `127.0.0.1`，生产必须注入 HTTPS 来源否则拒绝启动 |

- **管理与错误格式**：列表按 `id` 升序，`pageNum`/`pageSize` 默认 `1`/`10`（单页最多 `100`）；账号、显示名与角色名均为 `1–30` 字符。仅首管可分配内置的成员管理、角色管理只读角色；`admin` 不可分配，禁止修改本人或首管的角色与状态。管理接口路径 ID 仅接受正整数字符串，退出要求空正文。管理与台账成功返回 `{code, msg, data}` 或 `{code, msg, rows, total}`，失败返回 `{code, msg, errorCode}`（`code` 等于 HTTP 状态码）；认证错误沿用 `{error: {code, message, details}}`。排查时使用 `X-Request-ID` 关联审计日志。
- **站点托管**：`APP_API_PREFIX` 控制业务 API 前缀（默认 `/api`）。当前启动配置未声明静态目录输入，前端静态文件和 SPA 回退由站点服务器处理。

### 按需接入芯境

默认 `AUTH_LOGIN_MODE=local`，不挂载首跳与关联路由。选用芯境登录前，先按 [双库说明](database/README.md#芯境选配) 核对受控修订 `002`、`005` 或外管结构增量，并确认首管通道，再固定部署模式为 `xinjing`：`local` 保留本地登录，`test` 与 `production` 仅放行 `XJ_LOCAL_MEMBER_IDS`（逗号分隔 ID，默认空）中有本地口令的成员（网页、Bearer 与改密同受限）。关闭 `XJ_ENTRY_ENABLED` 时上述限制与成员关联管理仍保留。

启用 `XJ_ENTRY_ENABLED=true` 前，按应用与环境配置 `XJ_PUBLIC_KEY_FILE`（只读 RSA 公钥 PEM，至少 2048 位）、`XJ_KID`、`XJ_AUDIENCE` 与 `XJ_RESOURCE_CODE`（容器部署须只读挂载公钥）；配置缺失或公钥无效会阻断启动，签名私钥不得交给应用。

- **首跳与校验**：新标签页导航到 `<站点基址>/api/xinjing/entry`，仅接受单个 `xj_token`（最多 `8192` 字符），本机校验 RS256 签名、类型、签发方、受众、资源、有效期及主体。网关剥离站点前缀（如 `/tools/` 对应 `AUTH_COOKIE_PATH=/tools/api`），从首个代理起禁记查询串、原始 URL 与凭据，禁用预取与缓存，并留足至少 `16 KiB` 请求行与头空间；上游故障重定向至固定 `login#xj-error`，所有落地页响应 `no-store` 与 `no-referrer`。
- **首访策略**：`XJ_FIRST_VISIT=pending` 仅登记待授权，管理员核实完整主体后提交 `pending_id`、`expected_sub` 与新成员信息（或已有本地成员 ID），错配或重复关联返回 `409`（预关联提交 `sub`）；`prelinked` 拒绝陌生主体且不登记；`base_role` 仅为未关联人员一次性授予 `XJ_BASE_ROLE_KEY` 指定的有效普通角色。接入后新建本地账号禁止使用 `xj-` 前缀。
- 首跳票据的 `jti` 必须非空，UTF-8 长度最多 512 字节，不含 NUL 和首尾空白。验签和声明校验通过后，在查询成员前独立提交消费记录。即使待授权、准入失败或签发失败，重试也需要新票据。重复使用有效期内的同一标识会返回 303，跳转至 `login#xj-error`，不签发 Cookie，也不撤销当前会话。
- **落地行为**：获准进入时先撤销旧会话再签发应用 Cookie，303 跳转至 `app#xj-entered`；未获准时保留旧会话并进入隔离的 `login#xj-pending`、`#xj-denied`、`#xj-disabled` 或 `#xj-error`。纯芯境成员不可密码登录或改密；已有成员关联不改变原有权限与历史归属。
- **主体长度边界**：首跳与预关联的 `sub` 按 [模板存储边界](database/README.md#芯境选配) 限制为 `1–1024` UTF-8 字节且无 NUL 和首尾空白，非法输入不登记；`expected_sub` 按原文精确比对，不修剪、不截断。

### 按需接入助手

默认 `AGENT_BRIDGE_ENABLED=false`，不注册内部路由，助手权限不对外开放。受控库的 `001`、`003` 修订分别准备登录引用和助手权限。仅 Oracle 或外管库由 DBA 核对[手工输入](database/README.md)。启用时遵循[服务间契约](../../standards/agent-access-v1.md)。

- 应用端设置 `AGENT_BRIDGE_ENABLED=true`，`AGENT_BRIDGE_APP_ID` 与 Agent 的显式 `AGENT_ID` 精确一致；双方按应用与环境独立注入 `AGENT_BRIDGE_TOKEN`（禁止复用其他密钥），缺失则拒绝启用。外部绑定值仅来自部署配置，不接受用户、模型或业务参数覆盖。
- Agent 端的 `APP_ENV` 与应用端一致，`AGENT_BRIDGE_COOKIE_NAME` 为 `app_session_<APP_NAME>_<APP_ENV>`，`AGENT_BRIDGE_BASE_URL` 指向固定后端源（本机 `15012`，生产走受控内网 HTTPS）。网关须优先代理助手路径，隔离内部路径、服务头与 MCP，并关闭缓存与重定向。
- 内部仅开放 `POST /api/internal/agent/v1/{resolve,decide,tooling/in-use}`（不进入公开 OpenAPI）。首次按原始方法与单一凭据解析，后续仅凭原登录引用实时复核成员与权限：使用助手需 `business:agent:use`，复用与取数另需 `business:example:query`，取数仅返回在用工装的 `id` 与 `name`，无法复核时返回 `503`。

### OpenAPI 导出与前后端联验

向 React 前端交付接口契约时，在后端根目录用已安装环境导出到临时目录：

```bash
uv run python scripts/export_openapi.py --scope application --output <输出路径>
uv run python scripts/export_openapi.py --scope xinjing --output <选配输出路径>
```

Windows 使用 `.\.venv-windows\Scripts\python.exe` 替代 `uv run python`。`--scope application` 仅导出 12 条路径、14 个操作（server 为 `/api`）；`--scope xinjing` 单独导出 2 条路径、3 个管理操作（无需公钥或数据库）；省略 `--scope` 则导出全量文档。在前端将 `OPENAPI_SOURCE` 指向导出文件的绝对路径后，运行 `npm run api:sync` 与 `npm run api:check`。

本机联验前先准备好专用数据库，前端设置 `API_PROXY_TARGET=http://127.0.0.1:15012`，在后端与前端目录依次启动 `start local` 并从 `15010` 访问。子路径部署（如 `/tools/`）同步设置 `PUBLIC_PATH=/tools/` 与 `AUTH_COOKIE_PATH=/tools/api`，确保代理完整透传 `Origin`、`X-App-Client`、`Cookie`、`Set-Cookie`、`Authorization` 与 `X-Request-ID`。

## 4. 安装、验证与启停

Linux 需要 Python 3.13.x、uv、Bash、`flock`、`setsid`、`ps`、`curl`、`cmp` 与可读的 `/proc`；Windows 原生使用 [PowerShell 指南](../scripts/windows/README.md) 中的 `.\service.ps1` 与 `.venv-windows/`（Linux 使用 `.venv/`，两套环境各自独立维护）。

```bash
bash service.sh install
bash service.sh verify
bash service.sh run local
# 结束前台调试后再使用后台命令
bash service.sh start test
bash service.sh status
bash service.sh logs
# Ctrl+C 仅退出日志跟踪
bash service.sh restart local
bash service.sh stop
```

- `check local` 仅校验配置与依赖，不连接数据库。
- `install` 按锁定依赖导出带哈希的需求并从受控源同步，同时在虚拟环境内保存受控依赖输入快照供后续比对；`verify` 校验锁一致性并运行 Ruff、pytest 与对应平台控制器契约；`clean` 仅清理构建与检查输出，保留依赖、运行记录、日志与配置。
- 命令与进程 `APP_ENV` 冲突会立即中止。后台启动以 `/health/readiness` 返回 `200` 为就绪标准（数据库不可用时 `/health/liveness` 仍存活，readiness 返回 `503`），异常请排查日志与进程记录，切勿手工强杀进程。

## 5. 原生构建与运行

```bash
bash service.sh build production
BACKEND_DEPENDENCY_MODE=index bash service.sh build test
```

`build` 默认构建 `production`，校验依赖状态后生成 `dist/`（不运行测试），包含运行源码、锁文件、标准配置、Linux 入口与 `requirements.txt`，排除 DBA 输入、测试与私有环境文件：

- `wheels`（默认）：打包机需具备自带 `pip` 的 Python 3.13（Linux 可通过 `PYTHON_BIN` 指定），面向 Linux `x86_64` / CPython 3.13 收集离线 wheels，目标机无需联网源，仅需预装 Python 3.13、uv 与系统基础工具；
- `index`：仅附带锁定依赖清单，目标机安装时从受控依赖源拉取。

在源码或解压后的生产原生包目录按顺序执行（`check` 不连库也不启动调度器）：

```bash
bash service.sh install production
bash service.sh check production
bash service.sh run production   # 或 bash service.sh start production
```

## 6. 容器与发布

- **开发容器阶段**：多组件开发 Compose 选用 `Dockerfile` 的 `development` 阶段，设置 `APP_ENV=local`、`APP_CONTAINER=1`、`SERVER_HOST=0.0.0.0`（仅发布至宿主回环），将本组件 `.env.local` 只读挂载到 `/run/config/local.env` 并由 `APP_ENV_FILE` 选中。仅来自文件的数据库回环地址会映射为 `host.docker.internal`（显式进程值优先，空值阻断启动）。常驻目标目录 `/app/.startup/targets` 保持只读，首次核准或重绑在专用短任务中追加 `-f compose.prepare.yaml`。启动前会运行 `scripts/check_config.py local` 校验配置与驱动。
- **生产镜像构建与运行**：默认构建与本工程 `compose.yaml` 使用 `runtime` 阶段（按 `uv.lock` 安装运行依赖，不依赖宿主 `dist/` 或 `wheels/`），必须注入 HTTPS 的 `AUTH_WEB_ORIGINS` 与数据库连接字段（Oracle 另配 `DATABASE_SCHEMA`）。受控 PostgreSQL 还须按[启动说明](startup.md)完成版本与首管校验，只读挂载已绑定的 `production.json`。

```bash
docker build -t python-backend:local .
docker compose --env-file /dev/null run --rm --no-deps app python scripts/check_config.py production
docker compose --env-file /dev/null up -d --build
```

容器监听 `0.0.0.0:15012`，默认仅映射宿主回环。生产关闭自动重载。`SCHEDULER_ENABLED` 在 `local`、`test`、`production` 均默认 `true`，源码 Compose 沿用有效配置。多实例只指定一个调度主实例，其余显式设为 `false`，同时核对外部编排是否覆盖。正式发布与回退见 [交付说明](delivery.md)。
