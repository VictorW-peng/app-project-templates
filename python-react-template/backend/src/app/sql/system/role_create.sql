-- name: system.role.create
INSERT INTO ${schema}.sys_role (
    role_key, role_name, status, data_scope, remark,
    created_at, updated_at, created_by, updated_by, is_deleted
)
VALUES (
    :role_key, :role_name, 1, :data_scope, :remark,
    CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, :actor_id, :actor_id, 0
)
