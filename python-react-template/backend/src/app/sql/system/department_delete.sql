-- name: system.dept.delete
UPDATE ${schema}.sys_department
SET is_deleted = 1, updated_at = CURRENT_TIMESTAMP, updated_by = :actor_id
WHERE id = :dept_id AND is_deleted = 0
