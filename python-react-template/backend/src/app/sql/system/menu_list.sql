-- name: system.menu.list
SELECT
    id,
    parent_id,
    menu_name,
    menu_type,
    path,
    component,
    permission,
    icon,
    order_num,
    visible,
    status
FROM ${schema}.sys_menu
WHERE is_deleted = 0
ORDER BY order_num ASC, id ASC
