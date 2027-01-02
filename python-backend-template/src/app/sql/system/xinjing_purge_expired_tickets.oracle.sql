-- name: system.xinjing.purge_expired_tickets
-- dialect: oracle
DELETE FROM ${schema}.sys_xinjing_ticket_jti
WHERE application = :application AND environment = :environment AND issuer = :issuer
  AND jti IN (
      SELECT jti FROM ${schema}.sys_xinjing_ticket_jti
      WHERE application = :application AND environment = :environment AND issuer = :issuer
        AND expires_at <= FROM_TZ(CAST(:now_utc AS TIMESTAMP), 'UTC')
      ORDER BY expires_at FETCH FIRST 128 ROWS ONLY
  )
