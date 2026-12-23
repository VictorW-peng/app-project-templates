-- name: system.user.delete
UPDATE ${schema}.sys_user
SET is_deleted = 1,
    updated_at = CURRENT_TIMESTAMP,
    updated_by = :actor_id
WHERE id = :user_id
  AND is_deleted = 0
