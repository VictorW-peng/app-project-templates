-- name: system.dept.find_latest
SELECT id, parent_id, dept_name, order_num, status
FROM ${schema}.sys_department
WHERE parent_id = :parent_id
  AND dept_name = :dept_name
  AND created_by = :actor_id
  AND is_deleted = 0
ORDER BY id DESC
FETCH FIRST 1 ROW ONLY
