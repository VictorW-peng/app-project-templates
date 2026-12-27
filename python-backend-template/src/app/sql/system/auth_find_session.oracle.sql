-- name: system.auth.find_session
-- dialect: oracle
SELECT u.id, u.username, u.display_name, u.session_version, s.session_ref, SYS_EXTRACT_UTC(s.expires_at) AS expires_at
FROM ${schema}.sys_login_session s
JOIN ${schema}.sys_user u ON u.id = s.user_id
WHERE s.application = :application AND s.environment = :environment
  AND s.channel = :channel AND s.token_hash = :token_hash AND s.revoked_at IS NULL
  AND u.status = 1 AND u.is_deleted = 0 AND u.session_version = s.session_version
