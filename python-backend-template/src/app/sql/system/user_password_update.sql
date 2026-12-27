-- name: system.user.password.update
UPDATE ${schema}.sys_user
SET password_hash = :password_hash, updated_at = CURRENT_TIMESTAMP, updated_by = :actor_id
WHERE id = :user_id AND status = 1 AND is_deleted = 0
  AND password_hash = :old_hash AND session_version = :session_version
