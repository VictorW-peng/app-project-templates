-- name: system.xinjing.purge_expired_tickets
DELETE FROM ${schema}.sys_xinjing_ticket_jti
WHERE application = :application AND environment = :environment AND issuer = :issuer
  AND jti IN (
      SELECT jti FROM ${schema}.sys_xinjing_ticket_jti
      WHERE application = :application AND environment = :environment AND issuer = :issuer
        AND expires_at <= :now_utc
      ORDER BY expires_at LIMIT 128
  )
