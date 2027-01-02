# 系统管理数据库契约

应用通过共享 SQLAlchemy Session 和 `src/app/sql/system/` 中的命名 SQL 访问下表。按数据库管理方式选择上线流程。

## 表和关系

| 表 | 作用 | 关键字段 |
| --- | --- | --- |
| `sys_user` | 成员 | `id`, `username`, `password_hash`, `display_name`, `status`, `session_version`, `failed_attempts`, `last_failure_at`, 审计字段和 `is_deleted` |
| `sys_role` | 角色 | `id`, `role_key`, `role_name`, `status`, `data_scope`, `remark`, 审计字段和 `is_deleted` |
| `sys_user_role` | 用户角色关系 | `user_id`, `role_id`, 审计字段和 `is_deleted` |
| `sys_department` | 部门树 | `id`, `parent_id`, `dept_name`, `order_num`, `status`, 审计字段和 `is_deleted` |
| `sys_menu` | 目录、菜单和按钮权限 | `id`, `parent_id`, `menu_name`, `menu_type`, `path`, `component`, `permission`, `icon`, `order_num`, `visible`, 审计字段和 `is_deleted` |
| `sys_role_menu` | 角色菜单关系 | `role_id`, `menu_id`, 审计字段和 `is_deleted` |
| `sys_login_session` | 每次登录 | `user_id`, `token_hash`, `session_ref`, `application`, `environment`, `channel`, `session_version`, `expires_at`, `revoked_at`, `created_at` |
| `sys_xinjing_identity` | [选配的首访及关联](README.md#芯境选配) | `id`, `application`, `environment`, `issuer`, `subject`, `first_seen_at`, `member_id` |
| `sys_xinjing_ticket_jti` | 首跳防重放 | `application`, `environment`, `issuer`, `jti`, `expires_at`, `consumed_at` |
| `sys_access_audit` | 访问与变更记录 | `occurred_at`, `application`, `environment`, `request_id`, `actor_id`, `action_key`, `target_id`, `http_status`, `detail` |

## 约束建议

- `sys_user.username` 和 `sys_role.role_key` 建立唯一约束；如果采用软删除，唯一性策略必须与 DBA 的历史数据保留策略一致。
- `sys_department(parent_id, dept_name)` 建议建立唯一约束，避免同一父节点下出现重复部门；`sys_menu(parent_id, menu_name)` 建议建立同类约束。
- `sys_user_role(user_id, role_id)` 和 `sys_role_menu(role_id, menu_id)` 建立唯一约束，应用层仍保留软删除字段。
- 所有业务表使用 `is_deleted = 0` 表示有效记录；`status = 1` 表示可用。
- `sys_department.parent_id` 根节点统一使用 `0`，并建立 `parent_id` 索引。
- `sys_login_session.token_hash` 建立唯一索引，`expires_at` 和 `(user_id, revoked_at)` 建立查询索引。会话表和票据消费表均按 `(application, environment, expires_at)` 建立过期清理索引。
- 票据消费表以 `(application, environment, issuer, jti)` 为主键。消费在成员准入前独立提交，已消费标识在有效期内不得再次使用。
- 每次登录均在同一事务写入独立随机 UUIDv4 字符串 `session_ref`，36 字符、非空、唯一。仅经服务鉴别后可按应用、环境、原引用复核本人，不得替代凭据，不得交给浏览器、模型或日志。Agent 无数据库访问权。
- `sys_access_audit.detail` 按 2000 字符声明，Oracle 仍受数据库字节上限约束。助手仅记合法运行和调用编号，授权差异使用受限长度的权限码和数字 ID。
- 在同应用和环境内，芯境发行者与主体唯一，空成员表示待授权，非空成员唯一。绑定锁定身份、目标及角色，核实完整主体后仅更新仍未关联的行。纯芯境成员口令列固定为不可验密标记 `!xinjing`，已关联的本地成员保留原散列。
- 首跳和预关联主体遵循[应用存储边界](README.md#芯境选配)。关联成功审计的目标为成员编号，详情含内部身份编号。拒绝或回滚时只记已锁定核实的待授权编号，无此记录时目标为空，不记录主体、请求中的候选编号或已回滚的新成员编号。
- 时间字段建议使用带时区类型；应用以 UTC 写入，展示层按用户时区格式化。
- `password_hash` 保存 `scrypt$N$r$p$salt$digest` 格式，禁止保存明文密码或可逆加密密码。

## SQL 方言

PostgreSQL 固定 `app`，Oracle 使用当前目标 schema。Oracle 时间读写通过 `.oracle.sql` 变体显式处理 UTC。登录验密锁定成员行，签发时复核原版本及密码散列。停用时成员版本递增，恢复启用不回退。两种关联整组替换均先锁目标并重查，按复合主键删除再插入。成功审计与本次变更共用事务。按应用、环境、请求 ID、操作、主体和目标合并多条增减记录，每行新增与移除各最多 45 项，重复清空记录空差异。换人时先单独提交旧登录撤销，失败与拒绝在变更回滚后独立记录。

## 上线前检查

- **受控 PostgreSQL** 按[启动说明](../startup.md)核准目标，使用 `prepare` 或 `db-migrate` 执行版本化修订。首次开通由 `prepare` 引导或使用 `admin-init`。不得另行写入首管散列或导入种子。
- **Oracle 或外管 PostgreSQL** 仅在全新环境按[DBA 说明](README.md)审核结构与种子脚本，安全配置首管 `password_hash`、角色、菜单权限与关联。存量库单独评审增量。

两种流程都需核对表、索引、外键、审计字段、schema 属主与应用授权。用脱敏数据验证查询和分页，再分别用网页 Cookie 与 API Bearer 检查 `/api/auth/login`、`/api/auth/me`、`/api/auth/logout`，验证单次退出与停用全撤。
