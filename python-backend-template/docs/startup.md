# PostgreSQL 首次启动与数据库交付

本文说明 Python 应用后端在开发、测试与生产环境中的 PostgreSQL 目标核准、Alembic 受控迁移、首管开通及 DBA 审阅规范。

## 1. 开发与测试环境准备

源码派生时请保留 `startup.json`、`.env.example`、启停脚本、迁移资源与业务迁移计划，并在同一项目内保持 `PROJECT_ID` 稳定。数据库实例、受控网络路由和单个应用账号由环境提供方预先准备；应用与脚本严禁自动建库、创建角色、接管存量业务数据或改写已发布修订。Windows 原生操作使用工程根目录 `.\service.ps1`（仅支持 `local` 与 `test`）。

- **仅独立源码**：在 Git 检出目录运行 `setup local`，拉取更新后用 `update local`。两项操作均不连接数据库。装配项目使用仓库根入口。正式原生包按 `deploy/source/README.md` 操作，DBA 审阅目录只提供核对材料。
- **配置优先级与数据库连接**：配置项在 `startup.json` 中声明（源码样例见 `.env.example`），命令与进程 `APP_ENV` 须一致，按“进程显式值 > 当前环境私有文件 > 声明安全默认值”生效，生产仅接受进程注入或显式 `APP_ENV_FILE`。PostgreSQL 连接采用独立字段配置（`DATABASE_TYPE`、`DATABASE_HOST`、`DATABASE_PORT`、`DATABASE_NAME`、`DATABASE_USERNAME`、`DATABASE_PASSWORD`、`DATABASE_SSL_MODE`），口令直接传原值，无需 URL 编码。TLS 模式支持 `disable`、`prefer`、`require`、`verify-ca`、`verify-full`，后两种验证模式需额外提供进程可读的 `DATABASE_SSL_ROOT_CERT`。
- **网页来源与 Cookie**：`AUTH_WEB_ORIGINS` 填写逗号分隔的精确网页源；部署在 `/tools/` 子路径时对应配置 `AUTH_COOKIE_PATH=/tools/api`，Cookie 名称自动生成为 `app_session_<APP_NAME>_<APP_ENV>`。`local` 和 `test` 仅用 `/health/readiness` 的 HTTP 200 响应及 `X-App-Project`、`X-App-Env`、`X-App-Service` 三个诊断头确认实例就绪。liveness 和生产环境不提供这些头。readiness 失败返回 503，不附加实例头。

推荐的本机首次启动顺序：

```bash
bash service.sh install
bash service.sh check local
bash service.sh prepare local
bash service.sh start local
```

- `check` 仅做离线配置校验，不连库。
- `prepare` 先探测实际目标连接（`db-inspect` 与首次确认会展示生效的 `DATABASE_HOST`/`DATABASE_PORT`；若经公网映射或代理转发导致服务端实际监听地址不同，会同步显示服务端地址），交互确认脱敏库名、环境、服务端与 schema 后输入 `yes` 完成绑定。`local` 在确认专库后默认 `auto`，`test` 默认 `validate`（确认专用后可显式设 `DATABASE_MIGRATION_MODE=auto`）。同团队其他开发者确认同一目标库时会复用已有登记，不重复执行已完成修订。
- **首管开通**：首次开通管理员时按提示输入用户名、显示名和隐藏口令（至少 8 字符、非全空白、UTF-8 不超过 72 字节）；若中途中断，可执行 `admin-init` 继续。非交互场景仅向本次命令传入 `FIRST_ADMIN_FILE`，指向受保护的 UTF-8 JSON（含 `username`、`display_name`、`password`，芯境通道另需确证的 `xinjing_subject`），完成后立即撤除该文件与变量。首次登录后建议核验 `/api/auth/me`、角色与退出。
- **机器可读输出**：`check`、`prepare`、`db-inspect`、`db-prepare`、`db-validate`、`db-migrate` 与 `admin-init` 均支持末尾追加 `-Json`（Windows）或 `--json`（Bash），返回单行脱敏协议 v1 JSON（`0` 完成、`1` 阻塞或失败、`2` 参数/协议错误）。机器调用不交互读取终端口令，首次确认与首管开通请使用交互入口或预先投递的受控文件。

## 2. 数据库目标核准（DATABASE_TARGET_FILE）

`DATABASE_TARGET_FILE` 是私有目标核准文件（默认路径 `.startup/targets/<环境>.json`），严禁提交到仓库或打入交付物。非交互部署前由环境提供方单独投递；生产环境必须独立核验真实实例、受信 TLS 或已批准的代理映射，不得仅凭应用自报地址推定信任。实例迁移、克隆或代理变更后均须重新核准：

```json
{"format":1,"project_id":"sample","environment":"production","instance_id":"reviewed-host","database_name":"sample_prod","dedicated":true,"domains":["application"],"approved_routes":[{"host":"db.example.invalid","port":5432,"server_addr":"192.0.2.4","server_port":5432,"database_oid":10001}]}
```

- 首次核准可省略 `database_id`（禁止设为 `null`）。迁移前会先校验原核准内容与文件系统原子写能力，不满足时不执行 DDL；提交成功后回写数据库 UUID。若过程意外中断，核对原批准后重新执行同版本 `db-migrate` 即可沿用库内 UUID。
- 后端与 Agent 服务各自维护独立的目标核准文件，共用同环境的应用账号。项目元数据登记使用 `format_version=2`，`application_role` 必须匹配当前登录账号，拒绝未知对象。若基础设施预先创建了 Agent 空 schema，可在后端核准文件的 `approved_empty_schemas` 中显式列出 `agentscope`、`agent_app`（默认空数组）；预留域必须为空、属主合法且应用账号拥有 `USAGE` 与 `CREATE` 权限，严禁借此接管已有对象。

## 3. 生产部署与回退

- **默认只读校验**：生产环境默认 `DATABASE_MIGRATION_MODE=validate`。变更前先备份数据库、身份与配置并在隔离环境演练恢复，随后使用 `db-inspect production` 核对归属、使用 `db-validate production` 校验版本、表结构、角色与首管状态。若遇到无登记或含未解释对象的存量库，立即中止并交由 DBA 评估。
- **执行迁移**：同一环境仅使用一个应用账号；在 `validate` 模式下仍可显式调用独立 `db-migrate` 执行迁移（需具备建表/预建域权限），再按需开通首管。若显式配置 `DATABASE_MIGRATION_MODE=auto`，Linux 托管服务与容器在每次冷启动时会核验已绑定目标并持锁执行增量修订（无增量不写库；常驻服务不接收首管文件）。
- **Compose 挂载约束**：通过 `DATABASE_TARGET_DIR` 挂载宿主机核准目录，常驻容器保持只读挂载；首次投递 `production.json` 需写回 UUID 时，仅在短任务中追加 `-f compose.prepare.yaml`。服务目录外的外部环境文件通过 `compose.file.yaml` 只读挂载。
- **发布后核验与回退**：上线后依次核实健康探针、登录通道、业务查询、权限与审计。异常时停止放量并保留脱敏日志与迁移历史；确认旧版本兼容当前结构后方可回切，否则将备份恢复至新批准的目标并重新核验。严禁自动降级、删表、清空历史、伪造成功标记或重放业务种子。
- **其他模式**：显式设为 `disabled` 表示由外部完全托管数据库版本（仍需保证正常访问与有效首管）。Oracle 沿用外部 DBA 流程，不使用 PostgreSQL 自动迁移。

## 4. DBA 审阅材料与业务修订计划

以下资源仅供 DBA 审阅与合规比对，禁止将单个 SQL 直接手工导入生产库：

- **锁与元数据**：迁移持库级咨询锁 `(1095782476, 1)` 串行复核，首管开通另持锁 `(1095782476, 2)`。`project-meta.sql` 初始化 v2 登记，`approve_domain`、`begin_stream` 与 `finish_stream` 负责核对当前登录并记录流转状态。
- **Alembic 基线与框架修订**：Python 3.13.x 使用 Alembic `1.20.1`、Mako `1.4.3`（MIT）及 MarkupSafe `3.0.4`（BSD-3-Clause），Linux `x86_64 cp313` 对应三个 wheel 合计约 `365 KiB`（离线包默认随 `wheels/` 交付）。请审阅 `src/app/db/startup/` 下的 `001.sql`–`005.sql`、`framework/versions/`、`shape.json`、`objects-*.json`、`permissions.py`、`ownership.sql`、`schema-owners.sql`、`agent-streams.sql` 与 `functions.sql`：修订 `001` 建立应用表、基础权限与序列，`002` 引入芯境，`003` 引入助手可分配权限，`004` 加入首管保留号双向约束，`005` 增加芯境票据消费表及票据和登录会话的过期清理索引。框架与业务分别记录在 `app.alembic_version` 与 `app.alembic_business_version`，共用同一受检事务。
- **业务迁移计划**：位于 `src/app/db/startup/business/plan.json`（初始为空数组）。新增业务修订时在 `business/versions/` 添加线性 Alembic 修订，并在 `plan.json` 中按顺序声明：
  - `revision`：修订标识；
  - `objects`：该版本完整对象清单（含约束与索引，格式为 `kind`/`object_name`/`parent_name`）；
  - `grants`：按对象名声明大写权限（表用逗号分隔 DML，视图/物化视图仅 `SELECT`，显式序列按需列 `USAGE` 或 `USAGE,SELECT`，标识列隐式序列默认不列）；增量修订仅校验必需权限，不自动授权；
  - `framework`：非空兼容框架版本列表。兼容性变更须新增修订，不得改写旧声明。框架调整列结构时，先将旧结构归档到 `shape.json` 的 `frameworkRevisions` 对应旧版本键下再更新 `framework`。框架升级不得覆盖既有业务计划与修订，空业务流不创建虚假历史。
- **配套 Agent 审核清单**：`reviewed.json` 保存已审核的 Agent v2 结构，`reviewed.sql` 按清单比对数据库目录（覆盖 `agentscope` 的 `0004_sops`、`0005_voice_profiles` 以及 `agent_app` 的 `0009_tool_confirmation`、`0010_embedded_mcp_service`、`0011_native_thinking`）。追加或升级对端版本时须同步复审，禁止从目标库反向生成批准清单。

## 5. 同库 Agent 业务域

在应用发布前独立审核并维护 `src/app/db/startup/agent-business.json`（默认为空对象，仅内置 `agentscope` 与 `agent_app`）。如需允许额外 Agent 业务域，在顶层以域名为键、下一层以修订号为键，每个修订提供非空 `baseline`、依赖的 `agent_app` 修订数组 `requires_framework`（无依赖传 `[]`）以及来自业务方经审核 `structure.json` 的完整 `objects` 数组（含 Alembic 历史表、约束与索引）。

基础设施预建的未登记业务域还必须在核准文件的 `approved_empty_schemas` 中逐项列出（仅限空域预留，不允许代管）。内置登录域、元数据域、应用域、系统域和历史域不可作为 Agent 业务域接入。
