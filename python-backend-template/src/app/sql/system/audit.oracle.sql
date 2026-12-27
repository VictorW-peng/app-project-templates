-- name: system.audit.write
-- dialect: oracle
INSERT INTO ${schema}.sys_access_audit (
    occurred_at, application, environment, request_id, actor_id, action_key,
    target_id, http_status, detail
) VALUES (
    FROM_TZ(CAST(:occurred_at AS TIMESTAMP), 'UTC'), :application, :environment, :request_id, :actor_id, :action_key,
    :target_id, :http_status, :detail
)
