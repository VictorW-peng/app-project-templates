-- name: system.auth.find_user
SELECT id, username, display_name, password_hash, status, session_version,
       failed_attempts, last_failure_at
FROM ${schema}.sys_user
WHERE username = :username AND is_deleted = 0
FOR UPDATE
