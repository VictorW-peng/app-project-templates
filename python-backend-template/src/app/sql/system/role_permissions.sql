-- name: system.role.permissions
SELECT rm.role_id, m.permission
FROM ${schema}.sys_role_menu rm
JOIN ${schema}.sys_menu m ON m.id = rm.menu_id
WHERE rm.role_id IN :ids AND rm.is_deleted = 0
  AND m.status = 1 AND m.is_deleted = 0 AND m.permission IS NOT NULL
ORDER BY m.permission
