-- name: system.role.delete
UPDATE ${schema}.sys_role
SET is_deleted = 1,
    updated_at = CURRENT_TIMESTAMP,
    updated_by = :actor_id
WHERE id = :role_id
  AND is_deleted = 0
