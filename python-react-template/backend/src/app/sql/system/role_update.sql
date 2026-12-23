-- name: system.role.update
UPDATE ${schema}.sys_role
SET role_name = COALESCE(:role_name, role_name),
    status = COALESCE(:status, status),
    data_scope = COALESCE(:data_scope, data_scope),
    remark = COALESCE(:remark, remark),
    updated_at = CURRENT_TIMESTAMP,
    updated_by = :actor_id
WHERE id = :role_id
  AND is_deleted = 0
