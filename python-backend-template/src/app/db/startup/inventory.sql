WITH objects AS (
    SELECT c.tableoid AS catalog, c.oid, c.relnamespace AS ns, c.relname AS object_name,
           CASE c.relkind WHEN 'r' THEN 'table' WHEN 'p' THEN 'table' WHEN 'S' THEN 'sequence'
               WHEN 'v' THEN 'view' WHEN 'm' THEN 'materialized_view' WHEN 'i' THEN 'index'
               WHEN 'I' THEN 'index' ELSE 'unsupported' END AS kind, '' AS parent_name
    FROM pg_catalog.pg_class c
    UNION ALL
    SELECT t.tableoid,t.oid,t.typnamespace,t.typname,'type','' FROM pg_catalog.pg_type t
    WHERE t.typrelid=0 AND NOT EXISTS (SELECT FROM pg_catalog.pg_type base WHERE base.typarray=t.oid)
    UNION ALL
    SELECT p.tableoid,p.oid,p.pronamespace,p.proname,'function','' FROM pg_catalog.pg_proc p
    UNION ALL
    SELECT k.tableoid,k.oid,c.relnamespace,k.conname,'constraint',c.relname
    FROM pg_catalog.pg_constraint k JOIN pg_catalog.pg_class c ON c.oid=k.conrelid WHERE k.contype <> 'n'
    UNION ALL
    SELECT t.tableoid,t.oid,c.relnamespace,t.tgname,'trigger',c.relname
    FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c ON c.oid=t.tgrelid WHERE NOT t.tgisinternal
    UNION ALL
    SELECT p.tableoid,p.oid,c.relnamespace,p.polname,'policy',c.relname
    FROM pg_catalog.pg_policy p JOIN pg_catalog.pg_class c ON c.oid=p.polrelid
    UNION ALL
    SELECT r.tableoid,r.oid,c.relnamespace,r.rulename,'rule',c.relname
    FROM pg_catalog.pg_rewrite r JOIN pg_catalog.pg_class c ON c.oid=r.ev_class WHERE r.rulename <> '_RETURN'
)
SELECT n.nspname AS schema_name,o.kind,o.object_name,o.parent_name FROM objects o
JOIN pg_catalog.pg_namespace n ON n.oid=o.ns
WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname !~ '^pg_(toast|temp)_?'
AND NOT EXISTS (SELECT FROM pg_catalog.pg_depend d WHERE d.classid=o.catalog AND d.objid=o.oid
                AND d.refclassid='pg_catalog.pg_extension'::regclass AND d.deptype='e')
ORDER BY 1,2,3,4
