-- name: system.user.roles.clear
UPDATE ${schema}.sys_user_role
SET is_deleted = 1
WHERE user_id = :user_id
  AND is_deleted = 0
