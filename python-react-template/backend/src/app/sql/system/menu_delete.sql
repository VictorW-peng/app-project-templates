-- name: system.menu.delete
UPDATE ${schema}.sys_menu
SET is_deleted = 1, updated_at = CURRENT_TIMESTAMP, updated_by = :actor_id
WHERE id = :menu_id AND is_deleted = 0
