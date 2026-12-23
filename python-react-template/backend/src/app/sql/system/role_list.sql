-- name: system.role.list
SELECT
    id,
    role_key,
    role_name,
    status,
    data_scope,
    remark,
    COALESCE((
        SELECT STRING_AGG(CAST(rm.menu_id AS TEXT), ',' ORDER BY rm.menu_id)
        FROM ${schema}.sys_role_menu rm
        WHERE rm.role_id = sys_role.id AND rm.is_deleted = 0
    ), '') AS menu_ids
FROM ${schema}.sys_role
WHERE is_deleted = 0
  AND (:role_name IS NULL OR role_name LIKE '%' || :role_name || '%')
  AND (:status IS NULL OR status = :status)
ORDER BY id DESC
OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY
