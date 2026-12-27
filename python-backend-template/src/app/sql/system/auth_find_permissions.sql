-- name: system.auth.find_permissions
SELECT
    r.role_key,
    m.permission
FROM ${schema}.sys_login_session s
JOIN ${schema}.sys_user u ON u.id = s.user_id
LEFT JOIN ${schema}.sys_user_role ur
  ON ur.user_id = u.id
 AND ur.is_deleted = 0
LEFT JOIN ${schema}.sys_role r
  ON r.id = ur.role_id
 AND r.status = 1
 AND r.is_deleted = 0
LEFT JOIN ${schema}.sys_role_menu rm
  ON rm.role_id = r.id
 AND rm.is_deleted = 0
LEFT JOIN ${schema}.sys_menu m
  ON m.id = rm.menu_id
 AND m.status = 1
 AND m.is_deleted = 0
WHERE s.application = :application AND s.environment = :environment
  AND s.session_ref = :session_ref AND s.revoked_at IS NULL
  AND s.user_id = :user_id AND s.session_version = :session_version
  AND u.status = 1 AND u.is_deleted = 0 AND u.session_version = s.session_version
