-- name: system.auth.purge_expired_sessions
DELETE FROM ${schema}.sys_login_session
WHERE application = :application AND environment = :environment
  AND id IN (
      SELECT id FROM ${schema}.sys_login_session
      WHERE application = :application AND environment = :environment
        AND expires_at <= :now_utc
      ORDER BY expires_at LIMIT 128
  )
