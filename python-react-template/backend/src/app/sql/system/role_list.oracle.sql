-- name: system.role.list
-- dialect: oracle
SELECT
    sys_role.id,
    sys_role.role_key,
    sys_role.role_name,
    sys_role.status,
    sys_role.data_scope,
    sys_role.remark,
    COALESCE((
        SELECT LISTAGG(TO_CHAR(rm.menu_id), ',') WITHIN GROUP (ORDER BY rm.menu_id)
        FROM ${schema}.sys_role_menu rm
        WHERE rm.role_id = sys_role.id AND rm.is_deleted = 0
    ), '') AS menu_ids
FROM ${schema}.sys_role
WHERE sys_role.is_deleted = 0
  AND (:role_name IS NULL OR sys_role.role_name LIKE '%' || :role_name || '%')
  AND (:status IS NULL OR sys_role.status = :status)
ORDER BY sys_role.id DESC
OFFSET :offset ROWS FETCH NEXT :limit ROWS ONLY
