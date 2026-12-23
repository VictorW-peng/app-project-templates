-- name: system.role.menu.add
INSERT INTO ${schema}.sys_role_menu (
    role_id, menu_id, created_at, updated_at, created_by, updated_by, is_deleted
)
VALUES (
    :role_id, :menu_id, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP,
    :actor_id, :actor_id, 0
)
