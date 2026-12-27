-- name: system.auth.revoke_session
UPDATE ${schema}.sys_login_session
SET revoked_at = :now_utc
WHERE token_hash = :token_hash AND revoked_at IS NULL AND application = :application
  AND environment = :environment AND channel = :channel
