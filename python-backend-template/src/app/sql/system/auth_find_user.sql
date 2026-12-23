-- name: system.auth.find_user
SELECT
    u.id,
    u.username,
    u.display_name,
    u.password_hash,
    u.email,
    u.phone,
    u.status,
    u.dept_id,
    d.dept_name
FROM ${schema}.sys_user u
LEFT JOIN ${schema}.sys_department d ON d.id = u.dept_id AND d.is_deleted = 0
WHERE u.username = :username
  AND u.is_deleted = 0
