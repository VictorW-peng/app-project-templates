-- name: system.dept.update
UPDATE ${schema}.sys_department
SET parent_id = COALESCE(:parent_id, parent_id),
    dept_name = COALESCE(:dept_name, dept_name),
    order_num = COALESCE(:order_num, order_num),
    status = COALESCE(:status, status),
    updated_at = CURRENT_TIMESTAMP,
    updated_by = :actor_id
WHERE id = :dept_id AND is_deleted = 0
