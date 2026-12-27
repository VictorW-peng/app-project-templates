-- name: system.auth.find_user
-- dialect: oracle
SELECT id, username, display_name, password_hash, status, session_version,
       failed_attempts, SYS_EXTRACT_UTC(last_failure_at) AS last_failure_at
FROM ${schema}.sys_user
WHERE username = :username AND is_deleted = 0
FOR UPDATE
