-- name: system.auth.purge_expired_sessions
-- dialect: oracle
DELETE FROM ${schema}.sys_login_session
WHERE application = :application AND environment = :environment
  AND id IN (
      SELECT id FROM ${schema}.sys_login_session
      WHERE application = :application AND environment = :environment
        AND expires_at <= FROM_TZ(CAST(:now_utc AS TIMESTAMP), 'UTC')
      ORDER BY expires_at FETCH FIRST 128 ROWS ONLY
  )
