-- Catalog definitions follow the reviewed Agent v2 protocol at 84a0e92. Any row blocks adoption.
WITH objects(ns,kind,parent,obj,owner_id,catalog,oid,definition) AS (
    SELECT c.relnamespace,
        CASE WHEN c.relispartition THEN 'partition' ELSE CASE c.relkind
        WHEN 'r' THEN 'table' WHEN 'p' THEN 'table' WHEN 'S' THEN 'sequence'
        WHEN 'v' THEN 'view' WHEN 'm' THEN 'materialized_view' WHEN 'i' THEN 'index'
        WHEN 'I' THEN 'index' ELSE 'unsupported' END END,
        '', c.relname::text, c.relowner, 'pg_class'::regclass, c.oid,
        CASE WHEN c.relkind IN ('i','I') THEN jsonb_build_array(pg_get_indexdef(c.oid), i.indisvalid, i.indisready)
             WHEN c.relkind IN ('r','p') THEN jsonb_build_array(c.relkind, c.relpersistence,
                 c.relrowsecurity, c.relforcerowsecurity,
                 (SELECT jsonb_agg(jsonb_build_array(a.attname,format_type(a.atttypid,a.atttypmod),
                      a.attnotnull, a.attidentity, a.attgenerated, pg_get_expr(d.adbin,d.adrelid),
                      a.attcollation::regcollation::text) ORDER BY a.attnum)
                  FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
                  WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped))
             WHEN c.relkind='S' THEN (SELECT jsonb_build_array(s.seqtypid::regtype::text,s.seqincrement,
                    s.seqmin,s.seqmax,s.seqcycle,s.seqcache,s.seqstart,dep.refobjid::regclass::text,
                    (SELECT attname FROM pg_attribute WHERE attrelid=dep.refobjid AND attnum=dep.refobjsubid))
                  FROM pg_sequence s LEFT JOIN pg_depend dep ON dep.objid=s.seqrelid AND dep.classid='pg_class'::regclass
                       AND dep.deptype IN ('a','i') AND dep.refclassid='pg_class'::regclass
                  WHERE s.seqrelid=c.oid)
             ELSE NULL END
    FROM pg_class c LEFT JOIN pg_index i ON i.indexrelid=c.oid WHERE c.relkind <> 'c'
    UNION ALL
    SELECT con.connamespace, 'constraint', c.relname::text, con.conname::text, c.relowner,
           'pg_constraint'::regclass, con.oid, jsonb_build_array(pg_get_constraintdef(con.oid), con.convalidated)
    FROM pg_constraint con JOIN pg_class c ON c.oid=con.conrelid WHERE con.contype <> 'n'
    UNION ALL
    SELECT c.relnamespace, 'trigger', c.relname::text, t.tgname::text, c.relowner, 'pg_trigger'::regclass,
           t.oid, jsonb_build_array(pg_get_triggerdef(t.oid), t.tgenabled)
    FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE NOT t.tgisinternal
    UNION ALL
    SELECT p.pronamespace, 'function', '', p.proname::text, p.proowner, 'pg_proc'::regclass, p.oid,
           jsonb_build_array(p.prosrc,p.prosecdef,p.proconfig,pg_get_function_identity_arguments(p.oid),
                             pg_get_function_result(p.oid),(SELECT lanname FROM pg_language WHERE oid=p.prolang))
    FROM pg_proc p
    UNION ALL
    SELECT t.typnamespace,'type','',t.typname::text,t.typowner,'pg_type'::regclass,t.oid,NULL
    FROM pg_type t LEFT JOIN pg_class c ON c.oid=t.typrelid
    WHERE (t.typrelid=0 OR c.relkind='c')
      AND NOT EXISTS (SELECT FROM pg_type base WHERE base.typarray=t.oid)
    UNION ALL
    SELECT c.relnamespace,'policy',c.relname::text,p.polname::text,c.relowner,'pg_policy'::regclass,p.oid,NULL
    FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid
    UNION ALL
    SELECT c.relnamespace,'rule',c.relname::text,r.rulename::text,c.relowner,'pg_rewrite'::regclass,r.oid,NULL
    FROM pg_rewrite r JOIN pg_class c ON c.oid=r.ev_class WHERE r.rulename <> '_RETURN'
), actual AS (
    SELECT jsonb_build_array(kind,parent,obj,definition) AS entry
    FROM objects o JOIN pg_namespace n ON n.oid=o.ns
    WHERE n.nspname = CAST(? AS text)
      AND NOT EXISTS (SELECT FROM pg_depend d WHERE d.classid=o.catalog AND d.objid=o.oid
                      AND d.refclassid='pg_extension'::regclass AND d.deptype='e')
), reviewed AS (
    SELECT jsonb_array_elements(CAST(? AS jsonb)) AS entry
)
(SELECT * FROM actual EXCEPT ALL SELECT * FROM reviewed)
UNION ALL
(SELECT * FROM reviewed EXCEPT ALL SELECT * FROM actual)
