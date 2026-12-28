# 系统管理数据库初始化

新版 PostgreSQL 专库按[首次启动与数据库交付](../startup.md)执行受控修订。以下手工输入仅供旧环境、外管和 Oracle 变更评估，不与版本历史混用。

表、字段、关系和兼容边界见[系统管理数据库契约](system-management-schema-contract.md)。

- `system-management-postgresql.sql`：PostgreSQL 结构脚本。
- `system-management-oracle.sql`：Oracle 12c+ 结构脚本。
- `system-management-seed-postgresql.template.sql`：PostgreSQL 管理员、角色、菜单和关系的种子模板。
- `system-management-seed-oracle.template.sql`：Oracle 管理员、角色、菜单和关系的种子模板。

这些文件仅作 DBA 输入，不会被应用或脚本执行。执行前必须由 DBA 根据目标环境审核、备份并纳入数据库变更单。

## 初始化顺序

1. 仅用于全新独立环境。PostgreSQL 使用专用数据库，固定 `DATABASE__SCHEMA=app`。Oracle 使用 DBA 预置用户及对应 schema，按 SQL*Plus 脚本执行，先确认用户和目标。两套结构均将自增起点设为 100，1–99 留给指定种子。
2. DBA 审核后先执行对应结构，检查表、索引、约束和运行账号的最小读写权限。Oracle 的 DDL 会提交，执行前准备独立回退方案。禁止向已有业务库重放上述输入。
3. 部署方指定唯一首管。在受控环境通过隐藏输入读取初始密码，调用 `app.system.security.hash_password` 生成带随机盐的 scrypt 散列。密码非全空白、8–256 字符且不超过 72 个 UTF-8 字节。仅向 DBA 安全交付散列。不得在命令参数、日志、Git、工单及模板中保存真实值。
4. DBA 在受保护的临时副本中按数据库字面量规则转义并替换 `REPLACE_WITH_ADMIN_USERNAME` 和 `REPLACE_WITH_ADMIN_PASSWORD_HASH`，检查无未替换项、关闭回显和语句正文记录、遇错即停。账号 1–30 字符，不能含首尾空白。核对后一次执行种子，失败按事务回滚并排查。不得依赖首访用户创建管理员。
5. 核对成员 1、admin 角色 1、唯一全权关联、两组管理角色的七项权限、台账权限和助手权限。种子仅登记 `business:agent:use`，不分配给任何角色。初始会话版本为 0，后续生成的成员和角色编号至少为 100。用受控账号验证登录、me、建角色、开通、授权、撤权、停用与退出。就绪探针只验证数据库连通性。

首建时即检查 `sys_login_session.session_ref` 非空、唯一，每次登录独立生成 UUIDv4。已有数据库追加助手时由 DBA 单独审核列、现存行逐行独立赋值、唯一约束及权限增量，不得从成员 ID 或令牌摘要推导。禁止重放首建脚本或自动授权。

## 芯境选配

首跳登记、预关联及 DBA 受控写入的 `subject` 必须非空、无 NUL、无首尾空白，按 UTF-8 编码最多 1024 字节。核实原文并精确写入，超限或非法输入直接拒绝，禁止截断或修剪。此上限是模板为兼容 PostgreSQL 唯一索引和 Oracle 字节列设置的应用存储边界，不代表芯境平台的限制。不要按列容量放宽，不改写历史主体。完整票据的 8192 字符上限另行计算。

未接项目无需加表。新项目完成上述初始化后、存量项目完成会话与权限基线核对后，由 DBA 在各自应用和环境的独立库或 schema 中仅追加一次 [PostgreSQL](xinjing-postgresql.sql) 或 [Oracle](xinjing-oracle.sql) 脚本。评估锁、字符集、索引长度和回退方案，授权运行账号读取、登记与关联，禁止重放种子。核对同一主体只能登记一次，多位待授权可共存，每个非空成员只能关联一次。Oracle 使用函数索引排除所有未关联行。

上线前至少留一条受控首管通道。部署方可在受控变更中锁定首管 1，核实完整主体后以绑定参数向 `sys_xinjing_identity` 写入服务名、环境、固定 issuer `xinjing`、subject 和 member_id，检查一对一约束并在同一事务留审计。也可明确将首管 ID 加入 `XJ_LOCAL_MEMBER_IDS`。业务页面不能关联管理员。回退先关入口，保留原绑定、不可验密标记和会话审计，不自动开放本地登录。

## 变更边界

应用只负责运行时业务读写，不负责创建或升级数据库对象。后续表结构变更必须新增
正式数据库变更单，由 DBA 提供向前脚本、回滚方案、锁影响评估和 PostgreSQL/Oracle
兼容性验证；不要把变更追加到本目录脚本并在应用启动时执行。
