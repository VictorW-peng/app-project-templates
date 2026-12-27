-- name: system.audit.write
INSERT INTO ${schema}.sys_access_audit (
    occurred_at, application, environment, request_id, actor_id, action_key,
    target_id, http_status, detail
) VALUES (
    :occurred_at, :application, :environment, :request_id, :actor_id, :action_key,
    :target_id, :http_status, :detail
)
