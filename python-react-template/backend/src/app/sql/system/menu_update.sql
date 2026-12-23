-- name: system.menu.update
UPDATE ${schema}.sys_menu
SET parent_id = COALESCE(:parent_id, parent_id),
    menu_name = COALESCE(:menu_name, menu_name),
    menu_type = COALESCE(:menu_type, menu_type),
    path = COALESCE(:path, path),
    component = COALESCE(:component, component),
    permission = COALESCE(:permission, permission),
    icon = COALESCE(:icon, icon),
    order_num = COALESCE(:order_num, order_num),
    visible = COALESCE(:visible, visible),
    updated_at = CURRENT_TIMESTAMP,
    updated_by = :actor_id
WHERE id = :menu_id AND is_deleted = 0
