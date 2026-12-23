-- name: system.user.role.add
INSERT INTO ${schema}.sys_user_role (user_id, role_id, is_deleted)
VALUES (:user_id, :role_id, 0)
