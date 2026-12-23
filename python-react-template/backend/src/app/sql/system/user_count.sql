-- name: system.user.count
SELECT COUNT(*)
FROM ${schema}.sys_user u
WHERE u.is_deleted = 0
  AND (:username IS NULL OR u.username LIKE '%' || :username || '%')
  AND (:status IS NULL OR u.status = :status)
  AND (:dept_id IS NULL OR u.dept_id = :dept_id)
