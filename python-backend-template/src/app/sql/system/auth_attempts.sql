-- name: system.auth.attempts
UPDATE ${schema}.sys_user
SET failed_attempts = :attempts, last_failure_at = :last_failure
WHERE id = :user_id AND is_deleted = 0
