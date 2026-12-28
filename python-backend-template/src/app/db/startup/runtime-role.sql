SELECT FROM pg_roles r
 WHERE r.rolname::text = :runtime AND r.rolcanlogin AND NOT r.rolsuper AND NOT r.rolcreaterole
   AND NOT r.rolcreatedb AND NOT r.rolreplication AND NOT r.rolbypassrls
   AND NOT pg_has_role(r.oid, CAST(:owner AS name), 'MEMBER')
   AND NOT has_database_privilege(r.oid,current_database(),'CREATE')
   AND NOT EXISTS (SELECT FROM pg_namespace n WHERE n.nspname !~ '^pg_(temp|toast)'
       AND has_schema_privilege(r.oid,n.oid,'CREATE'))
   AND NOT EXISTS (SELECT FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
       WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname !~ '^pg_(temp|toast)'
       AND pg_has_role(r.oid,c.relowner,'MEMBER'))
   AND NOT EXISTS (SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
       WHERE n.nspname='project_meta' AND has_function_privilege(r.oid,p.oid,'EXECUTE'))
