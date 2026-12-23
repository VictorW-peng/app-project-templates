-- name: system.menu.find
SELECT id, parent_id, menu_name, menu_type, path, component, permission,
       icon, order_num, visible
FROM ${schema}.sys_menu
WHERE id = :menu_id AND is_deleted = 0
