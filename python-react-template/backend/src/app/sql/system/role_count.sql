-- name: system.role.count
SELECT COUNT(*)
FROM ${schema}.sys_role
WHERE is_deleted = 0
  AND (:role_name IS NULL OR role_name LIKE '%' || :role_name || '%')
  AND (:status IS NULL OR status = :status)
