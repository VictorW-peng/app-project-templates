-- name: system.xinjing.consume_ticket
INSERT INTO ${schema}.sys_xinjing_ticket_jti (
    application, environment, issuer, jti, expires_at, consumed_at
) VALUES (
    :application, :environment, :issuer, :jti, :expires_at, :now_utc
)
ON CONFLICT (application, environment, issuer, jti) DO NOTHING
