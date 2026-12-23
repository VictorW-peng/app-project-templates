-- name: system.role.find
SELECT
    sys_role.id,
    sys_role.role_key,
    sys_role.role_name,
    sys_role.status,
    sys_role.data_scope,
    sys_role.remark,
    COALESCE((
        SELECT STRING_AGG(CAST(rm.menu_id AS TEXT), ',' ORDER BY rm.menu_id)
        FROM ${schema}.sys_role_menu rm
        WHERE rm.role_id = sys_role.id AND rm.is_deleted = 0
    ), '') AS menu_ids
FROM ${schema}.sys_role
WHERE sys_role.id = :role_id
  AND sys_role.is_deleted = 0
