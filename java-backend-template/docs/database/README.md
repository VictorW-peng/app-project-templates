# PostgreSQL 受控交付与外管输入

主库基线 PostgreSQL 14+，推荐 17.x。环境提供方准备专库、应用账号及基础权限。先按[首次启动与数据库交付](../startup.md)核准目标，禁止自动接管存量库。

- **受控 PostgreSQL** 用 `prepare` 或独立 `db-migrate` 执行 Flyway 版本化修订。`V1` 含缓存表，`V2` 含芯境身份表，`V3` 登记助手权限，`V4` 约束首管保留号，`V5` 记录已消费的芯境票据标识。结构版本与功能开关分开管理。首次由 `prepare` 引导或用 `admin-init` 开通首管，不导入下面的手工 SQL。
- **启动校验** 绑定目标后 `local` 默认 `auto`，`test` 和 `production` 默认 `validate`。独立迁移与显式 `auto` 共用当前环境的应用账号。业务接口、安装、构建、离线预检、健康探针、默认测试及打包不执行迁移。
- **外管 PostgreSQL** 仅在 `DATABASE_MIGRATION_MODE=disabled` 且由 DBA 管理时使用下述手工输入。全量脚本仅用于全新空库。Oracle 扩展库另走 DBA 流程，不使用这些文件。

## 外管库文件

| 文件 | 连接目标 | 用途 |
| --- | --- | --- |
| [create-database-and-user.template.sql](create-database-and-user.template.sql) | Docker 容器 `base-postgres` 的维护库 `postgres` | 通过 `docker exec` 创建基座账号和业务数据库，使用 Bash 执行 |
| [postgresql-schema-and-seed.template.sql](postgresql-schema-and-seed.template.sql) | 新建的空业务库 | 一次完成全部基座表、缓存表、索引、注释、基础数据和身份序列起点 |

Redis 和 database 两种缓存模式使用同一份完整初始化 SQL；缓存表统一创建，Redis 模式下不使用该表。无需额外的缓存建表文件。

建库文件保留 `.sql` 文件名，但内容是包含 SQL 的 Bash 命令模板，使用 `bash` 执行，不直接导入数据库客户端。默认通过 Docker 容器 `base-postgres` 内的 psql 执行，DBA 执行前确认实际容器名。

## 外管空库执行顺序

1. 确认目标 PostgreSQL 实例、数据库名称、应用账号、schema 和执行权限。
2. 审核建库 SQL，将 `REPLACE_WITH_DB_PASSWORD` 替换为受控密码。真实密码只保留在受控执行副本，不回写仓库。
3. 使用 Bash 执行建库模板，通过 `docker exec` 连接容器内的维护库 `postgres`，默认使用 `postgres` 管理账号。不能放在事务中，也不能使用 `psql --single-transaction`。
4. 连接新建业务库，优先以应用 owner 执行完整初始化，确认目标业务库尚未初始化。若 DBA 已提前创建账号和空库，直接从本步骤开始。
5. 审核管理员密码、系统参数和菜单权限，确认表、索引和身份序列后再启动应用。

以下示例在本目录执行，Docker 权限和数据库认证由 DBA 环境提供。执行前确认容器名 `base-postgres`，并完成建库模板中的密码占位符替换：

```bash
# 第一步：通过模板内的 docker exec 创建应用账号和业务数据库。
bash create-database-and-user.template.sql

```

### 外管空库的首管与权限输入

第二步在已连接空业务库的受控 psql 会话执行。部署方通过受控输入向同一会话提供两个 psql 变量（支持 `\getenv` 的客户端可从进程环境读取）。禁止把密码或散列放在命令行、历史、仓库、SQL 日志或发布物。确认数据库及客户端日志脱敏后才执行。

```sql
\getenv first_admin_username FIRST_ADMIN_USERNAME
\getenv first_admin_password_hash FIRST_ADMIN_PASSWORD_HASH
\i postgresql-schema-and-seed.template.sql
\unset first_admin_username
\unset first_admin_password_hash
```

- `first_admin_username` 由部署方指定，去首尾空白后 1–30 字符。`first_admin_password_hash` 是部署方在受控环境用 Spring Security `new BCryptPasswordEncoder().encode(rawPassword)` 或等价工具生成的 60 字符 BCrypt 散列。通过无回显输入提供非空白原文，8–256 字符且不超过 72 个 UTF-8 字节。只传散列，确保保留美元符号，禁止截断。变量缺失或散列格式错误不得继续。
- 首管用户与角色均为 1，授权查询确认有效关联后赋予 `*:*:*`。角色 2、3 是成员和角色管理员，分别关联 100/1001/1002/1046、101/1008/1009。1047 为查看示例业务，1048 为使用助手，后者仅在启用助手后可选。均不自动授予普通角色。用户及角色序列从 100、菜单序列从 2000 开始。角色排序必填，普通角色默认 100。
- `sys_user.session_version` 初值为 0，停用与递增必须同一事务完成，重新启用保留版本。禁止通过回退版本恢复登录。登录审计以成员 ID 标识操作者，匿名拒绝记为短横线。

## 外管库追加助手权限

- 外管空库的完整初始化已含助手权限。外管存量库由 DBA 先备份并核对 schema、菜单编号 1048 和 `business:agent:use`，再审核[权限增量](postgresql-agent-permission.template.sql)。增量短时锁定菜单写入，已有相同记录只复核，冲突则回滚并核清来源。禁止重跑空库脚本。
- 核对权限记录与原角色关联，再注入独立服务配置并启用桥接。需要工具访问时，由授权管理员显式给普通角色勾选两项权限。
- 回退时先停助手。若同时撤销本次新增授权，先由管理员在「角色与权限」中核对并撤回助手权限，再关闭桥接。关闭后页面不再列出这项权限。默认保留权限行、原角色关联及审计。确需删除本次新增的权限行时，由 DBA 在维护事务中确认无 `sys_role_menu` 引用且编号和权限码都属于本次新增，方可删除。不得回退用户会话版本。

## 芯境身份与首管

受控库随框架修订交付。外管空库脚本包含身份表和票据消费表。外管存量库由 DBA 备份后审核[独立增量](postgresql-xinjing.template.sql)，已有身份表时只追加 `sys_xinjing_ticket_jti` 及其过期索引。运行账号需要该表的 `SELECT, INSERT, DELETE` 权限。

每次消费按发行方与 `jti` 唯一登记，先清理最多 128 条已到期的记录。消费事务在成员准入前独立提交。票据原文不落库，记录到期不影响应用会话。

登记由数据库记录首次时间，用唯一键防重。确认时先锁定身份行并核对完整主体，再锁定目标成员或角色。建号、授权、关联与成功审计同事务提交，冲突返回 409，失败审计独立写入。已有绑定只复核原成员，不缓存票据和关联，不重复授予角色。

- 只关联验签后的固定发行方与完整主体。主体按精确值唯一，非空成员编号唯一。DBA 预关联也须符合[应用存储边界](../api.md#可选芯境入口与成员关联)，主体非空、无 NUL 和首尾空白，UTF-8 至多 1024 字节，不自动修剪或截断。表中时间使用 TIMESTAMPTZ。待授权记录不创建成员。纯芯境成员使用 `xj-` 随机账号和不可验密标记 `!xinjing`，不分配本地口令。已有本地成员保持原口令及身份。
- 首管可用部署清单显式开放已核验本地首管的成员编号。若需预关联首管，只能由部署方和 DBA 在受控事务核验可信来源的完整主体、目标应用与环境、启用状态和实际首管角色后操作。先分别确认主体及成员均未关联，再向该表写入固定 issuer `xinjing`、参数化的 subject 与既有 member_id。冲突中止，禁止覆盖。完整主体、票据和口令不得进脚本、命令行或日志。应用管理接口拒绝关联首管与管理身份。
- 回退先关闭首跳并保留接入模式和管理员本地限制。保留原成员、关联、角色、历史和审计，不能删除关联后重建身份。若需立即收回已签发登录，须按成员停用流程执行。

## 外管全量脚本的表分组

| 分组 | 表 |
| --- | --- |
| 用户与组织 | `sys_user`、`sys_dept`、`sys_post` |
| 角色与菜单 | `sys_role`、`sys_menu` |
| 芯境身份与票据消费 | `sys_xinjing_identity`、`sys_xinjing_ticket_jti` |
| 授权关联 | `sys_user_role`、`sys_role_menu`、`sys_role_dept`、`sys_user_post` |
| 字典与参数 | `sys_dict_type`、`sys_dict_data`、`sys_config` |
| 审计日志 | `sys_oper_log`、`sys_logininfor` |
| 共享缓存 | `sys_cache_entry` |

共 16 张表。缓存表用于临时状态，不存放业务事实；登录态属于敏感数据，缓存表的访问、备份与清理按认证数据管理。

## 外管脚本使用边界

- 本模板仅用于新建环境，禁止对已有业务库重跑，不重复插入管理员、字典或菜单，不重置已有数据的身份序列。
- 建库模板通过 psql 的 `-v ON_ERROR_STOP=1` 设置遇错停止；完整初始化使用 `\set ON_ERROR_STOP on`。使用支持变量安全引用的 psql 客户端，保留 SQL 事务边界。
- 完整初始化使用 BEGIN/COMMIT 包裹，任一步失败应停止并回滚，不继续执行后续语句。
- 建库不能使用事务。账号创建成功但建库失败时，账号可能已保留，由 DBA 核对后处理，不自动删除账号补偿。
- 不包含 DROP/TRUNCATE，不删除、清空或覆盖已有库、表和账号；不使用 IF NOT EXISTS 掩盖对象冲突。
- 表应由应用账号拥有；若由其他账号创建，DBA 需授予相应 schema 访问权限与表的 SELECT、INSERT、UPDATE、DELETE 权限，并检查身份序列权限。

缓存模式的选择、配置及实例重启要求见 [缓存后端开关](../operations/cache.md)。
