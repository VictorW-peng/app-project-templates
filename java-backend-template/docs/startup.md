# PostgreSQL 首次启动与数据库交付

## 开发和测试

保留 startup.json、.env.example、脚本、迁移资源和业务计划。PROJECT_ID 在同一项目内保持稳定。由环境提供方准备专库、受控路由和单个应用登录。禁止建库、创建角色、接管存量数据或改写已发布修订。Windows 使用服务目录下的 service.ps1，原生运行限 local 和 test。

独立 Git 检出可先[准备本地配置](../README.md#独立源码首次运行)（`setup local`），后续模板新增配置项可用 `update local` 同步并按需更新依赖，或直接 `start local`。显式 `setup` 与 `update` 均不连接数据库；仅首次启动或待完成标记存在时才执行下述受控准备，已初始化项目 `update` 后不会重跑首次 `prepare`。已装配项目使用项目根入口。

首次确认和 `db-inspect` 先显示生效的连接入口（`DATABASE_HOST` 和 `DATABASE_PORT`）。如果 PostgreSQL 接收连接的地址或端口不同，会额外显示服务端地址。云服务器公网转内网、端口映射都可能产生这种差异。请按开发机可访问的入口配置，核对数据库归属后再确认。目标绑定保留两端地址。

配置随 `startup.json` 声明，样例见 `.env.example`。命令与进程 `APP_ENV` 必须一致。显式进程值优先，其次为组件当前环境文件、声明中的安全默认。生产只读显式指定的 `APP_ENV_FILE` 或纯进程注入。UTF-8 文件使用逐行字面量赋值，保留特殊字符，重复键、未闭合引号和文件内选择器会阻断启动。私有文件不得提交或打包。

PostgreSQL 连接分开提供 DATABASE_TYPE、DATABASE_HOST、DATABASE_PORT、DATABASE_NAME、DATABASE_USERNAME、DATABASE_PASSWORD 和 DATABASE_SSL_MODE。口令按原值传入，无需 URL 编码。TLS 可选 disable、prefer、require、verify-ca、verify-full。两种验证模式还需提供容器或原生进程可读的 DATABASE_SSL_ROOT_CERT。

根据浏览器实际源填写 AUTH_WEB_ORIGINS，多个来源用英文逗号分隔。公开路径 /tools/ 对应 AUTH_COOKIE_PATH=/tools/api。Cookie 名为 app_session_<APP_NAME>_<APP_ENV>。调试探针保留正文，另回 X-App-Project、X-App-Env、X-App-Service，生产不附加。

```bash
bash service.sh install
bash service.sh check local
bash service.sh prepare local
bash service.sh start local
```

check 只做离线检查。prepare 先检查实际目标，首次交互须逐项核对脱敏库名、环境、服务端与 schema，再输入 yes。local 仅在已确认专库默认 auto。test 默认 validate，确认专用后可显式设 DATABASE_MIGRATION_MODE=auto。第二位开发者确认原目标后复用登记，避免重复执行已成功版本。

首次开通管理员时，按提示输入用户名、显示名称和密码。密码至少 8 个字符，不能全为空白，按 UTF-8 编码后最多 72 字节。终端不回显密码。校验失败时会说明原因，只需重新输入密码。开通中断后可用 `admin-init` 继续。

非交互开通时，仅向此任务提供 `FIRST_ADMIN_FILE`，指向受保护的 UTF-8 JSON，包含 `username`、`display_name`、`password`，仅芯境通道另需确证的 `xinjing_subject`。密码规则相同，校验失败时命令退出，修正文件后重试。完成后撤除输入。运行身份首次登录后检查 /api/auth/me、角色和退出。新建或追加助手不自动给普通成员助手权限。

check、prepare、db-inspect、db-prepare、db-validate、db-migrate 和 admin-init 支持末尾追加 `-Json`（Windows）或 `--json`（Bash）。此时只返回一行脱敏协议 v1 结果，完成返回 0，阻塞或执行失败返回 1，参数或协议错误返回 2。细分动作可能报告 pending，按 next 继续；prepare 成功须无待办。机器调用不读取终端口令，首次确认与开通应使用交互入口或预先受控投递文件。

## 目标核准

DATABASE_TARGET_FILE 是私有目标文件。首次非交互部署由提供方单独投递，示例仅展示结构。生产必须核验真实实例、受信 TLS 或批准的代理映射，不能从应用自报的地址推定信任。主机和端口对应连接配置，server_addr、server_port、database_oid 对应实际 PostgreSQL 连接。多条路由逐条核准。实例迁移、克隆或代理变化需重新核对。禁止把文件打入制品或提交。

```json
{"format":1,"project_id":"sample","environment":"production","instance_id":"reviewed-host","database_name":"sample_prod","dedicated":true,"domains":["application"],"approved_routes":[{"host":"db.example.invalid","port":5432,"server_addr":"192.0.2.4","server_port":5432,"database_oid":10001}]}
```

默认文件为 .startup/targets/<环境>.json。首次核准可省略 database_id，禁止设为 null。准备前先核对原批准与文件系统原子替换能力，未满足时不执行 DDL。提交后写回 UUID。若中断，核对原批准后再执行同版 db-migrate，沿用库内 UUID。已绑定且一致时不试写目录。

后台与助手各保留独立目标文件，共用同环境的应用登录。项目登记 format_version=2，application_role 必须匹配实际登录。拒绝旧协议和未知对象。若基础设施同时预建了助手空域，受控批准方可在后端文件的 approved_empty_schemas 列出 agentscope、agent_app。缺省为空。预留域必须为空，属主为应用、当前库所有者或 pg_database_owner，应用须有 USAGE、CREATE。不得借预留域接管已有对象。登记后核对完整归属、版本、历史和清单。

## 生产部署和回退

- 默认 validate。先备份数据库、身份与部署配置，在隔离目标演练恢复，核准发布窗口并隔离写流量。用 db-inspect production 核实归属，以 db-validate production 比较版本、结构、角色和首管。待开通时仅数据库校验可完成。旧库无登记或含未解释对象时停止，由 DBA 另行评估接管，禁止伪造历史。
- 当前环境只用一个应用登录。独立 db-migrate 在 validate 下仍可运行。先核实数据库 CREATE 权限或已批准的预建域权限，再按需开通首管。生产登录需要管理本应用对象，validate 只约束工具行为。业务访问、审计、成员与助手授权仍由应用控制。
- 显式 DATABASE_MIGRATION_MODE=auto 时，Linux 托管服务和容器每次冷启动均核验已绑定目标、持锁检查并执行增量。无增量则不重写。常驻服务不接收首管文件。默认 validate 拒绝空库与待迁移状态。独立运行无需额外交接进程。
- Compose 通过 DATABASE_TARGET_DIR 指定宿主目录。常驻卷只读。首次审批投递 production.json 后，给同一组合追加 -f compose.prepare.yaml，仅对短任务开放写回。服务目录外的文件用 compose.file.yaml 只读挂载。避免使用 env_file 解析秘密。启动、重启均由受控部署入口管理。
- 发布后核实探针、实际登录通道、查询、权限与审计。失败时停止放量，保留脱敏阶段和实际工具历史。确认旧版兼容后才回切。否则恢复备份到另行批准的目标，核准身份、路由和数据后重新校验。禁止自动降级、删表、清空历史、补写成功标记或重放业务种子。
- 显式 disabled 由外部管理，版本未经验证，仍需正常访问和有效首管。Oracle 仅作扩展数据源，迁移只针对 PostgreSQL 主连接，不能走动态路由或从库。

## DBA 审阅材料

仅供审阅。不要将单个 SQL 直接导入目标。库锁 (1095782476,1) 串行复核，首管另取 (1095782476,2)。同一事务或交叉核验过的物理连接执行同库操作。project-meta.sql 初次建立 v2 登记，approve_domain 核对当前登录，begin_stream 和 finish_stream 记录目标和完成状态。另一方可先登记，追加前验证已登记服务与历史。每次升级同时审查受管对象清单、实际权限、依赖和回退条件。

Java 17 用 Flyway 11.14.1 核心及 PostgreSQL 模块，Apache License 2.0，两份 JAR 合计约 0.75 MiB，离线缓存需同时预置。dba-review 从同版框架与业务资源导出，原生发布另比对 JAR 内实际内容。主库实际 schema 代入 appSchema。空库到 1 为应用表、缓存、基础权限和序列，1 到 2 为芯境，2 到 3 为助手可分配权限，3 到 4 加入首管保留号双向约束并收窄菜单权限。检查 framework/V*.sql、shape.json、objects-*.json、Privileges.java 和 ownership.sql、schema-owners.sql、agent-streams.sql 和 functions.sql。Flyway 分别写 java_framework_history 和 java_business_history 的 flyway_schema_history，已完成前缀可按原计划恢复。业务目录 app-business/src/main/resources/db/business 内 plan.json 初始为空，新版按连续整数版本填写 script、objects、grants、framework。脚本名如 V1__orders.sql。

业务计划为数组，每项 objects 是该版本完整对象清单，按框架清单的 kind、object_name、parent_name 格式列出包括约束与索引在内的所有对象。grants 按对象名列出大写操作，表用逗号分隔的 DML，视图与物化视图只用 SELECT。显式序列按需列 USAGE 或 USAGE,SELECT，标识列隐式序列默认不给权限。增量版本核对必需操作，不自动授予权限。framework 列出非空兼容版本，实际起点按原登记依赖检查，待执行和最终业务修订按目标框架检查。兼容性变化须新增修订，不得改写旧声明。框架变更列结构时，先将原结构存入 shape.json 的 frameworkRevisions 下各受影响的旧版本键，再更新 framework。旧数据存在保留号冲突时须经 DBA 审核处置，禁止自动修复。先在派生测试库演练，再随下一版交付。框架更新不得覆盖已有业务计划和修订。空业务流不创建虚假历史。

reviewed.json 和 reviewed.sql 独立保存配套 Agent 84a0e92 已审核的 v2 结构。支持 agentscope 的 0004_sops、0005_voice_profiles 及 agent_app 的 0009_tool_confirmation、0010_embedded_mcp_service。追加前同时核对登记、目录定义、实际历史及依赖。升级对端时按新版本同步复审，禁止从目标库反向生成批准清单。

## 同库 Agent 业务域

在应用发布前独立审核并维护 `app-server/src/main/resources/db/agent-business.json`。默认空对象，只允许内置的 agentscope 和 agent_app。要允许额外业务域，在顶层以该域名为键，下一层以修订号为键。每个修订包含非空字符串 `baseline`、依赖的 agent_app 修订数组 `requires_framework`（无依赖用空数组）和 `objects`。后者来自业务方经审核的 structure.json 中该域该修订的完整定义数组，包含 Alembic 历史表、约束与索引。不得从运行目标反向生成批准内容。每个追加或升级均须重新审核。

Infra 预建未登记的域还必须在本服务批准文件的 `approved_empty_schemas` 中逐个列出。该列表仅允许空域预留，不允许代管。已登记域必须独立匹配审核清单、登记、实际历史、权限和目录。内置登录域、元数据域、应用域、系统域和历史域不作为 Agent 业务域接入。
