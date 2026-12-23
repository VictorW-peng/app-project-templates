-- name: system.auth.revoke_session
UPDATE ${schema}.sys_login_session
SET revoked_at = CURRENT_TIMESTAMP
WHERE token_hash = :token_hash
  AND revoked_at IS NULL
