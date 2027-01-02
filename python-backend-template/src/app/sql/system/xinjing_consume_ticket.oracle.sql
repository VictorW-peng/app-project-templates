-- name: system.xinjing.consume_ticket
-- dialect: oracle
INSERT INTO ${schema}.sys_xinjing_ticket_jti (
    application, environment, issuer, jti, expires_at, consumed_at
) VALUES (
    :application, :environment, :issuer, :jti, FROM_TZ(CAST(:expires_at AS TIMESTAMP), 'UTC'), FROM_TZ(CAST(:now_utc AS TIMESTAMP), 'UTC')
)
