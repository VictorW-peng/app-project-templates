-- name: system.user.list
-- dialect: oracle
SELECT
    u.id,
    u.username,
    u.display_name,
    u.email,
    u.phone,
    u.status,
    u.dept_id,
    d.dept_name,
    COALESCE(
        LISTAGG(r.role_name, ', ') WITHIN GROUP (ORDER BY r.role_name),
        ''
    ) AS roles,
    COALESCE(
        LISTAGG(TO_CHAR(ur.role_id), ',') WITHIN GROUP (ORDER BY ur.role_id),
        ''
    ) AS role_ids,
    u.created_at,
    u.updated_at
FROM ${schema}.sys_user u
LEFT JOIN ${schema}.sys_department d ON d.id = u.dept_id AND d.is_deleted = 0
LEFT JOIN ${schema}.sys_user_role ur ON ur.user_id = u.id AND ur.is_deleted = 0
LEFT JOIN ${schema}.sys_role r ON r.id = ur.role_id AND r.is_deleted = 0
WHERE u.is_deleted = 0
  AND (:username IS NULL OR u.username LIKE '%' || :username || '%')
  AND (:status IS NULL OR u.status = :status)
  AND (:dept_id IS NULL OR u.dept_id = :dept_id)
GROUP BY u.id, u.username, u.display_name, u.email, u.phone, u.status,
         u.dept_id, d.dept_name, u.created_at, u.updated_at
ORDER BY u.id DESC
OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY
