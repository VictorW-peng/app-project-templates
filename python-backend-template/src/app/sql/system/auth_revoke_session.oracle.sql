-- name: system.auth.revoke_session
-- dialect: oracle
UPDATE ${schema}.sys_login_session
SET revoked_at = FROM_TZ(CAST(:now_utc AS TIMESTAMP), 'UTC')
WHERE token_hash = :token_hash AND revoked_at IS NULL AND application = :application
  AND environment = :environment AND channel = :channel
