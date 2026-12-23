-- name: system.menu.create
INSERT INTO ${schema}.sys_menu (
    parent_id, menu_name, menu_type, path, component, permission, icon,
    order_num, visible, created_at, updated_at, created_by, updated_by, is_deleted
)
VALUES (
    :parent_id, :menu_name, :menu_type, :path, :component, :permission, :icon,
    :order_num, :visible, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP,
    :actor_id, :actor_id, 0
)
