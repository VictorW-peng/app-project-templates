-- name: system.auth.create_session
INSERT INTO ${schema}.sys_login_session (
    user_id, token_hash, session_ref, application, environment, channel, session_version,
    created_at, expires_at
) VALUES (
    :user_id, :token_hash, :session_ref, :application, :environment, :channel, :session_version,
    :created_at, :expires_at
)
