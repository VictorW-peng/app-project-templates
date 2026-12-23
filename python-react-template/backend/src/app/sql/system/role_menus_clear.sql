-- name: system.role.menus.clear
UPDATE ${schema}.sys_role_menu
SET is_deleted = 1,
    updated_at = CURRENT_TIMESTAMP,
    updated_by = :actor_id
WHERE role_id = :role_id
  AND is_deleted = 0
