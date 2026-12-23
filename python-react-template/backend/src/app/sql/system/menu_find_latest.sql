-- name: system.menu.find_latest
SELECT id, parent_id, menu_name, menu_type, path, component, permission,
       icon, order_num, visible
FROM ${schema}.sys_menu
WHERE parent_id = :parent_id
  AND menu_name = :menu_name
  AND created_by = :actor_id
  AND is_deleted = 0
ORDER BY id DESC
FETCH FIRST 1 ROW ONLY
