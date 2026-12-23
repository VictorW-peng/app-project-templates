-- name: system.dept.list
SELECT id, parent_id, dept_name, order_num, status
FROM ${schema}.sys_department
WHERE is_deleted = 0
ORDER BY order_num ASC, id ASC
