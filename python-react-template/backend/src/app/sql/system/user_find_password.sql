-- name: system.user.find_password
SELECT password_hash
FROM ${schema}.sys_user
WHERE id = :user_id
  AND is_deleted = 0
