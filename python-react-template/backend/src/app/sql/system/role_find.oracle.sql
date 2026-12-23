-- name: system.role.find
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
WHERE sys_role.id = :role_id
  AND sys_role.is_deleted = 0
