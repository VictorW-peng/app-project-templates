-- Only application schemas may be pre-created by the infrastructure owner.
SELECT n.nspname,
       n.nspowner = r.oid AS own,
       (n.nspowner IN (r.oid, d.datdba) OR pg_get_userbyid(n.nspowner) = 'pg_database_owner') AS approved,
       has_schema_privilege(n.oid,'USAGE') AND has_schema_privilege(n.oid,'CREATE') AS writable
FROM pg_catalog.pg_namespace n
JOIN pg_catalog.pg_database d ON d.datname = current_database()
JOIN pg_catalog.pg_roles r ON r.rolname = session_user
WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname !~ '^pg_(toast|temp)_?'
AND NOT EXISTS (SELECT FROM pg_catalog.pg_depend dep WHERE dep.classid=n.tableoid AND dep.objid=n.oid
                AND dep.refclassid='pg_catalog.pg_extension'::regclass AND dep.deptype='e')
