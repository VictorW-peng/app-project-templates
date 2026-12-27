-- name: system.member.roles
SELECT ur.user_id, r.id, r.role_key, r.role_name
FROM ${schema}.sys_user_role ur
JOIN ${schema}.sys_role r ON r.id = ur.role_id
WHERE ur.user_id IN :ids AND ur.is_deleted = 0 AND r.status = 1 AND r.is_deleted = 0
ORDER BY r.id
