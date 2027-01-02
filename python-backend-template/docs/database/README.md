# 系统管理数据库初始化

受控 PostgreSQL 专库按[首次启动与数据库交付](../startup.md)运行 `prepare`，或通过 `db-migrate` 执行经审核的 Alembic 修订，再用 `admin-init` 开通首管。已绑定的开发专库默认 `auto`，测试与生产默认 `validate`。不得对受控库重放本目录的结构或种子 SQL。

表结构、字段、关联关系与双库兼容边界见 [系统管理数据库契约](system-management-schema-contract.md)。

- `system-management-postgresql.sql`：PostgreSQL 结构脚本。
- `system-management-oracle.sql`：Oracle 12c+ 结构脚本。
- `system-management-seed-postgresql.template.sql`：PostgreSQL 管理员、角色、菜单和关系的种子模板。
- `system-management-seed-oracle.template.sql`：Oracle 管理员、角色、菜单和关系的种子模板。

这些文件仅作 DBA 输入，不会被应用或脚本执行。执行前必须由 DBA 根据目标环境审核、备份并纳入正式数据库变更单。

## Oracle 与外管 PostgreSQL 的手工初始化

1. 仅用于全新独立环境。PostgreSQL 使用专用数据库并固定 `DATABASE_SCHEMA=app`；Oracle 使用 DBA 预置用户及对应 schema（按 SQL*Plus 脚本执行，先确认用户与目标）。两套结构均将自增起点设为 `100`，`1–99` 保留给预置种子。
2. DBA 审核后先执行结构脚本，核对表、索引、约束及应用账号最小读写权限（Oracle 的 DDL 会隐式提交，执行前需准备独立回退方案）。严禁向已有业务库重放这些脚本。
3. 部署方指定唯一首管，在受控环境通过无回显输入读取初始密码，调用 `app.system.security.hash_password` 生成带随机盐的 scrypt 散列（密码要求非全空白、`8–256` 字符且不超过 `72` 个 UTF-8 字节），仅向 DBA 安全交付散列；严禁在命令行参数、日志、Git、工单或模板中留存明文或真实散列。
4. DBA 在受保护的临时副本中按数据库字面量规则转义并替换 `REPLACE_WITH_ADMIN_USERNAME` 与 `REPLACE_WITH_ADMIN_PASSWORD_HASH`（账号 `1–30` 字符且无首尾空白），确认无残留占位符、关闭回显与语句日志并遇错即停，一次执行种子脚本（失败按事务回滚）。不得依赖首访用户创建管理员。
5. 核对成员 `1`、admin 角色 `1`、唯一全权关联、两组管理角色的七项权限、台账权限与助手权限（种子仅登记 `business:agent:use`，不默认分配给任何角色），初始会话版本为 `0`，后续生成的成员与角色 ID 均从 `100` 起。随后用受控账号验证登录、`/me`、创建角色、开通成员、授权、撤权、停用与退出。

Oracle 或外管 PostgreSQL 首建时须确认 `sys_login_session.session_ref` 非空且唯一（每次登录独立生成 UUIDv4）。已有数据库追加助手能力时，由 DBA 单独审核新增列、为现存行逐行生成独立值、唯一约束及权限增量，不得从成员 ID 或令牌摘要推导，禁止重放首建脚本或自动授权。

登录签发和退出时各清理本应用、本环境下最多 128 条已过期会话。无论是否启用芯境，运行账号都需要 `sys_login_session` 的 `SELECT, INSERT, UPDATE, DELETE` 权限。外管存量库由 DBA 审核后追加 `ix_login_session_expires` 索引并核对删除权限。

## 芯境选配

首跳登记、预关联及 DBA 受控写入的 `subject` 必须非空、无 NUL、无首尾空白，且 UTF-8 编码不超过 `1024` 字节；核实原文后精确写入，超限或非法输入直接拒绝，严禁截断或修剪。该上限是为兼容 PostgreSQL 唯一索引与 Oracle 字节列设定的应用存储边界，不代表芯境平台限制；完整票据的 `8192` 字符上限另行计算。

受控 PostgreSQL 修订 `002` 建立身份表，`005` 建立票据消费表，即使关闭功能也不跳过修订。仅 Oracle 或外管 PostgreSQL 在未接入时可省略芯境脚本。此类环境完成上述初始化后（或存量项目完成会话与权限基线核对后），由 DBA 在各自应用和环境的独立库或 schema 中仅追加执行一次 [PostgreSQL](xinjing-postgresql.sql) 或 [Oracle](xinjing-oracle.sql) 脚本，评估锁影响、字符集、索引长度与回退方案，并授予运行账号读取、登记与关联权限（禁止重放种子）。核对同一主体仅能登记一次、多位待授权可共存、每个非空成员仅能关联一次（Oracle 使用函数索引排除未关联行）。

已有身份表时只追加 `sys_xinjing_ticket_jti` 及其过期索引。运行账号需要票据消费表的 `SELECT, INSERT, DELETE` 权限。每次消费先按应用和环境清理最多 128 条到期记录，再按发行方与 `jti` 唯一登记。仅保留标识和时间，禁止保存票据原文。

上线前至少保留一条受控首管通道：部署方可在受控变更中锁定首管 `1`，核实完整主体后通过绑定参数向 `sys_xinjing_identity` 写入服务名、环境、固定 issuer `xinjing`、`subject` 与 `member_id`（检查一对一约束并在同一事务留审计）；也可显式将首管 ID 加入 `XJ_LOCAL_MEMBER_IDS`。业务管理页不允许关联管理员。回退时先关闭首跳入口，保留原绑定、不可验密标记与审计记录，不自动放开本地登录。

## 变更边界

运行时业务读写不执行本目录脚本。外管环境的后续变更须提交正式变更单，由 DBA 审阅向前脚本、回滚方案、锁影响及双库兼容性。
