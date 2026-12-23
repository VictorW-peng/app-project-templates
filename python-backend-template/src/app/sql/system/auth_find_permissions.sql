-- name: system.auth.find_permissions
SELECT
    r.role_key,
    m.permission
FROM ${schema}.sys_user_role ur
JOIN ${schema}.sys_role r
  ON r.id = ur.role_id
 AND r.status = 1
 AND r.is_deleted = 0
LEFT JOIN ${schema}.sys_role_menu rm
  ON rm.role_id = r.id
 AND rm.is_deleted = 0
LEFT JOIN ${schema}.sys_menu m
  ON m.id = rm.menu_id
 AND m.status = 1
 AND m.is_deleted = 0
WHERE ur.user_id = :user_id
  AND ur.is_deleted = 0
