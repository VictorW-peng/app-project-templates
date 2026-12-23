-- name: system.user.find_id_by_username
SELECT id
FROM ${schema}.sys_user
WHERE username = :username
  AND is_deleted = 0
