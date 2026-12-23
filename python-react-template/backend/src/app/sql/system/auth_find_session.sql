-- name: system.auth.find_session
SELECT
    s.user_id AS id,
    u.username,
    u.display_name,
    u.password_hash,
    u.email,
    u.phone,
    u.status,
    u.dept_id,
    d.dept_name
FROM ${schema}.sys_login_session s
JOIN ${schema}.sys_user u ON u.id = s.user_id AND u.is_deleted = 0
LEFT JOIN ${schema}.sys_department d ON d.id = u.dept_id AND d.is_deleted = 0
WHERE s.token_hash = :token_hash
  AND s.revoked_at IS NULL
  AND s.expires_at > CURRENT_TIMESTAMP
