-- name: system.dept.find
SELECT id, parent_id, dept_name, order_num, status
FROM ${schema}.sys_department
WHERE id = :dept_id AND is_deleted = 0
