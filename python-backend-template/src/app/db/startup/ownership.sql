-- Any row is an unexpected owner or an unsafe application login.
WITH login AS (SELECT * FROM pg_catalog.pg_roles WHERE rolname=session_user),
owned AS (
    SELECT c.tableoid AS catalog, c.oid, c.relowner AS owner, c.relnamespace AS ns FROM pg_catalog.pg_class c
    UNION ALL SELECT p.tableoid,p.oid,p.proowner,p.pronamespace FROM pg_catalog.pg_proc p
    UNION ALL SELECT t.tableoid,t.oid,t.typowner,t.typnamespace FROM pg_catalog.pg_type t
        WHERE t.typrelid=0 AND NOT EXISTS (SELECT FROM pg_catalog.pg_type base WHERE base.typarray=t.oid)
)
SELECT 1 FROM login WHERE current_user <> session_user OR rolsuper OR rolcreatedb OR rolcreaterole
UNION ALL
SELECT 1 FROM owned o JOIN pg_catalog.pg_namespace n ON n.oid=o.ns
WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname !~ '^pg_(toast|temp)_?'
  AND o.owner <> (SELECT oid FROM login)
  AND NOT EXISTS (SELECT FROM pg_catalog.pg_depend d WHERE d.classid=o.catalog AND d.objid=o.oid
                  AND d.refclassid='pg_catalog.pg_extension'::regclass AND d.deptype='e')
UNION ALL
SELECT 1 FROM pg_catalog.pg_default_acl d CROSS JOIN LATERAL aclexplode(d.defaclacl) a
WHERE d.defaclrole=(SELECT oid FROM login) AND d.defaclobjtype IN ('r','S') AND a.grantee<>d.defaclrole
UNION ALL
SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
CROSS JOIN LATERAL aclexplode(c.relacl) a
WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname !~ '^pg_(toast|temp)_?'
  AND a.grantee<>c.relowner AND NOT EXISTS (SELECT FROM pg_catalog.pg_depend d
      WHERE d.classid=c.tableoid AND d.objid=c.oid AND d.refclassid='pg_catalog.pg_extension'::regclass AND d.deptype='e')
UNION ALL
SELECT 1 FROM pg_catalog.pg_namespace n CROSS JOIN LATERAL aclexplode(n.nspacl) a
WHERE n.nspname='project_meta' AND a.grantee<>n.nspowner
UNION ALL
SELECT 1 FROM pg_catalog.pg_attribute col JOIN pg_catalog.pg_class c ON c.oid=col.attrelid
JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
CROSS JOIN LATERAL aclexplode(col.attacl) a
WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname !~ '^pg_(toast|temp)_?'
  AND a.grantee<>c.relowner AND NOT EXISTS (SELECT FROM pg_catalog.pg_depend d
      WHERE d.classid=c.tableoid AND d.objid=c.oid AND d.refclassid='pg_catalog.pg_extension'::regclass AND d.deptype='e')
