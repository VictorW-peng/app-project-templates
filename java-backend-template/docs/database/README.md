# PostgreSQL 新建环境模板

本目录只用于新建环境，不用于已有业务库的升级或数据修复。SQL 仅由 DBA 审核执行，应用、安装、启动、构建和测试流程均不得自动建库、建表或写种子。基座主库为 PostgreSQL 13+，Oracle 扩展库不执行这些文件。

## 保留文件

| 文件 | 连接目标 | 用途 |
| --- | --- | --- |
| [create-database-and-user.template.sql](create-database-and-user.template.sql) | Docker 容器 `base-postgres` 的维护库 `postgres` | 通过 `docker exec` 创建基座账号和业务数据库，使用 Bash 执行 |
| [postgresql-schema-and-seed.template.sql](postgresql-schema-and-seed.template.sql) | 新建的空业务库 | 一次完成全部基座表、缓存表、索引、注释、基础数据和身份序列起点 |

完整初始化日期为 **2026-09-14**。Redis 和 database 两种缓存模式使用同一份完整初始化 SQL；缓存表统一创建，Redis 模式下不使用该表。无需额外的缓存建表文件。

建库文件保留 `.sql` 文件名，但内容是包含 SQL 的 Bash 命令模板，使用 `bash` 执行，不直接导入数据库客户端。默认通过 Docker 容器 `base-postgres` 内的 psql 执行，DBA 执行前确认实际容器名。

## 执行顺序

1. 确认目标 PostgreSQL 实例、数据库名称、应用账号、schema 和执行权限。
2. 审核建库 SQL，将 `REPLACE_WITH_DB_PASSWORD` 替换为受控密码。真实密码只保留在受控执行副本，不回写仓库。
3. 使用 Bash 执行建库模板，通过 `docker exec` 连接容器内的维护库 `postgres`，默认使用 `postgres` 管理账号。不能放在事务中，也不能使用 `psql --single-transaction`。
4. 连接新建业务库，优先以应用 owner 执行完整初始化，确认目标业务库尚未初始化。若 DBA 已提前创建账号和空库，直接从本步骤开始。
5. 审核管理员密码、系统参数和菜单权限，确认表、索引和身份序列后再启动应用。

以下示例在本目录执行，Docker 权限和数据库认证由 DBA 环境提供。执行前确认容器名 `base-postgres`，并完成建库模板中的密码占位符替换：

```bash
# 第一步：通过模板内的 docker exec 创建应用账号和业务数据库。
bash create-database-and-user.template.sql

# 第二步：连接新建业务库，一次完成结构和基础数据初始化。
docker exec -i base-postgres \
  psql -X -v ON_ERROR_STOP=1 -U java_backend_template_local -d java_backend_template_local \
  < postgresql-schema-and-seed.template.sql
```

## 表分组

| 分组 | 表 |
| --- | --- |
| 用户与组织 | `sys_user`、`sys_dept`、`sys_post` |
| 角色与菜单 | `sys_role`、`sys_menu` |
| 授权关联 | `sys_user_role`、`sys_role_menu`、`sys_role_dept`、`sys_user_post` |
| 字典与参数 | `sys_dict_type`、`sys_dict_data`、`sys_config` |
| 审计日志 | `sys_oper_log`、`sys_logininfor` |
| 共享缓存 | `sys_cache_entry` |

共 15 张表。缓存表用于临时状态，不存放业务事实；登录态和验证码属于敏感数据，缓存表的访问、备份与清理按认证数据管理。

## 使用边界

- 本模板仅用于新建环境，禁止对已有业务库重跑，不重复插入管理员、字典或菜单，不重置已有数据的身份序列。
- 建库模板通过 psql 的 `-v ON_ERROR_STOP=1` 设置遇错停止；完整初始化使用 `\set ON_ERROR_STOP on`。完整初始化导入其他客户端时需移除该 psql 指令并启用遇错停止，保留 SQL 事务边界。
- 完整初始化使用 BEGIN/COMMIT 包裹，任一步失败应停止并回滚，不继续执行后续语句。
- 建库不能使用事务。账号创建成功但建库失败时，账号可能已保留，由 DBA 核对后处理，不自动删除账号补偿。
- 不包含 DROP/TRUNCATE，不删除、清空或覆盖已有库、表和账号；不使用 IF NOT EXISTS 掩盖对象冲突。
- 开发种子保留 `admin/admin123`（满足登录口令 8 位策略）和既有权限配置；生产上线前必须修改密码，审核初始密码参数及登录验证码设置。
- 表应由应用账号拥有；若由其他账号创建，DBA 需授予相应 schema 访问权限与表的 SELECT、INSERT、UPDATE、DELETE 权限，并检查身份序列权限。
- 后续新增基座表或基础数据直接维护完整初始化模板，保持本目录只服务于新建环境。

缓存模式的选择、配置及实例重启要求见 [缓存后端开关](../operations/cache.md)。
