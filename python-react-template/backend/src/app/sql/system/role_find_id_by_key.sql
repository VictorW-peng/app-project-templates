-- name: system.role.find_id_by_key
SELECT id
FROM ${schema}.sys_role
WHERE role_key = :role_key
  AND is_deleted = 0
