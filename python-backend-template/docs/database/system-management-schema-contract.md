# 系统管理数据库契约

系统管理 API 依赖以下外部数据库对象。本文档是 DBA 变更输入，不是应用启动时执行的迁移脚本。应用只通过 `src/app/sql/system/` 中的命名 SQL 访问这些表，部署前必须由目标环境的数据库变更流程创建并验证对象。可执行的 PostgreSQL/Oracle 初始化结构和种子模板见 [`database/`](.)。

## 表和关系

| 表 | 作用 | 关键字段 |
| --- | --- | --- |
| `sys_user` | 后台用户 | `id`, `username`, `password_hash`, `display_name`, `email`, `phone`, `status`, `dept_id`, `created_at`, `updated_at`, `created_by`, `updated_by`, `is_deleted` |
| `sys_role` | 角色 | `id`, `role_key`, `role_name`, `status`, `data_scope`, `remark`, 审计字段和 `is_deleted` |
| `sys_user_role` | 用户角色关系 | `user_id`, `role_id`, 审计字段和 `is_deleted` |
| `sys_department` | 部门树 | `id`, `parent_id`, `dept_name`, `order_num`, `status`, 审计字段和 `is_deleted` |
| `sys_menu` | 目录、菜单和按钮权限 | `id`, `parent_id`, `menu_name`, `menu_type`, `path`, `component`, `permission`, `icon`, `order_num`, `visible`, 审计字段和 `is_deleted` |
| `sys_role_menu` | 角色菜单关系 | `role_id`, `menu_id`, 审计字段和 `is_deleted` |
| `sys_login_session` | 登录会话 | `id`, `user_id`, `token_hash`, `expires_at`, `revoked_at`, `client_ip`, `created_at` |

## 约束建议

- `sys_user.username` 和 `sys_role.role_key` 建立唯一约束；如果采用软删除，唯一性策略必须与 DBA 的历史数据保留策略一致。
- `sys_department(parent_id, dept_name)` 建议建立唯一约束，避免同一父节点下出现重复部门；`sys_menu(parent_id, menu_name)` 建议建立同类约束。
- `sys_user_role(user_id, role_id)` 和 `sys_role_menu(role_id, menu_id)` 建立唯一约束，应用层仍保留软删除字段。
- 所有业务表使用 `is_deleted = 0` 表示有效记录；`status = 1` 表示可用。
- `sys_department.parent_id` 根节点统一使用 `0`，并建立 `parent_id` 索引。
- `sys_login_session.token_hash` 建立唯一索引，`expires_at` 和 `(user_id, revoked_at)` 建立查询索引。
- 时间字段建议使用带时区类型；应用以 UTC 写入，展示层按用户时区格式化。
- `password_hash` 保存 `scrypt$N$r$p$salt$digest` 格式，禁止保存明文密码或可逆加密密码。

## SQL 方言

默认 SQL 使用 PostgreSQL 的 `STRING_AGG`、`CAST(... AS TEXT)` 和字符串拼接语法；Oracle 使用同名 Mapper statement 的 `.oracle.sql` 变体，当前覆盖 `LISTAGG` 和 `TO_CHAR` 差异。增加新 SQL 时，应为确有差异的语句增加方言文件，并在 `backend/tests/unit/test_sql_mapper.py` 中验证目录加载和选择结果。

## 上线前检查

1. DBA 审核并执行 [`database/`](.) 中与目标数据库匹配的结构脚本。
2. DBA 按本契约检查表、索引、外键、审计字段、schema owner 和应用账号授权。
3. 使用对应的种子模板生成并审核初始化数据；必须替换占位符，不能使用示例密码。
4. 使用脱敏数据验证 `src/app/sql/system/` 中的查询和分页语句。
5. 首次上线前配置管理员账号的 `password_hash`，并配置至少一个角色、菜单权限和用户角色关系。
6. 再启用生产环境的 `auth.required=true`，通过 `/api/auth/login`、`/api/auth/me` 和 `/api/auth/logout` 做冒烟验证。
