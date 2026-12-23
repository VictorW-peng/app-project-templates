-- name: system.auth.create_session
INSERT INTO ${schema}.sys_login_session (
    token_hash,
    user_id,
    expires_at,
    client_ip,
    created_at
)
VALUES (
    :token_hash,
    :user_id,
    :expires_at,
    :client_ip,
    CURRENT_TIMESTAMP
)
