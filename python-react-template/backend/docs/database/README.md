# 系统管理数据库初始化

本目录提供系统管理模块的数据库初始化输入：

表、字段、关系和兼容边界见[系统管理数据库契约](system-management-schema-contract.md)。

- `system-management-postgresql.sql`：PostgreSQL 结构脚本。
- `system-management-oracle.sql`：Oracle 12c+ 结构脚本。
- `system-management-seed-postgresql.template.sql`：PostgreSQL 管理员、角色、菜单和关系的种子模板。
- `system-management-seed-oracle.template.sql`：Oracle 管理员、角色、菜单和关系的种子模板。

这些文件不是应用迁移，也不会被 `install.sh`、`start.sh`、`build.sh`、`publish.sh`
或应用启动代码自动执行。执行前必须由 DBA 根据目标环境审核、备份并纳入数据库变更单。

## 初始化顺序

1. 确认应用使用的 `DATABASE__SCHEMA` 与目标 schema 一致。PostgreSQL 脚本默认使用
   `app`，如需其他 schema，执行前由 DBA 做定点替换；Oracle 脚本默认在当前用户 schema
   下执行。
2. 在低风险环境先执行对应的结构脚本，并检查表、索引、约束和授权。
3. 使用对应数据库的 `system-management-seed-*.template.sql` 生成并审核种子 SQL。必须替换所有
   `REPLACE_WITH_...` 占位符，尤其是 `password_hash`；不得把明文密码写入 SQL、Git、
   日志或工单附件。
4. 使用脱敏数据验证登录、菜单权限、用户角色、部门树和会话过期逻辑。
5. 生产启用 `auth.required=true` 前，先通过 `/api/auth/login`、`/api/auth/me` 和
   `/api/auth/logout` 做冒烟验证。

## 变更边界

应用只负责运行时业务读写，不负责创建或升级数据库对象。后续表结构变更必须新增
正式数据库变更单，由 DBA 提供向前脚本、回滚方案、锁影响评估和 PostgreSQL/Oracle
兼容性验证；不要把变更追加到本目录脚本并在应用启动时执行。
