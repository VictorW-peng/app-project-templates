-- name: system.auth.attempts
-- dialect: oracle
UPDATE ${schema}.sys_user
SET failed_attempts = :attempts, last_failure_at = FROM_TZ(CAST(:last_failure AS TIMESTAMP), 'UTC')
WHERE id = :user_id AND is_deleted = 0
