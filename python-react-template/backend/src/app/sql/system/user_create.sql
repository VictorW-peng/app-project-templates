-- name: system.user.create
INSERT INTO ${schema}.sys_user (
    username, password_hash, display_name, email, phone, status, dept_id,
    created_at, updated_at, created_by, updated_by, is_deleted
)
VALUES (
    :username, :password_hash, :display_name, :email, :phone, 1, :dept_id,
    CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, :actor_id, :actor_id, 0
)
