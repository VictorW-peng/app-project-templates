-- name: system.dept.create
INSERT INTO ${schema}.sys_department (
    parent_id, dept_name, order_num, status, created_at, updated_at,
    created_by, updated_by, is_deleted
)
VALUES (
    :parent_id, :dept_name, :order_num, :status, CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP, :actor_id, :actor_id, 0
)
