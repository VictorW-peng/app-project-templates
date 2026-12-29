SELECT p.proname, p.prosrc
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_language l ON l.oid=p.prolang
WHERE p.pronamespace='project_meta'::regnamespace AND NOT p.prosecdef AND l.lanname='plpgsql'
AND NOT p.proisstrict AND p.provolatile='v'
AND has_function_privilege(session_user,p.oid,'EXECUTE')
AND p.proconfig=ARRAY['search_path=pg_catalog, pg_temp']
AND CASE p.proname
    WHEN 'approve_domain' THEN p.oid='project_meta.approve_domain(text,text,text,text)'::regprocedure
    WHEN 'begin_stream' THEN p.oid='project_meta.begin_stream(text,text,text,text,text,text,text,text,jsonb)'::regprocedure
    WHEN 'finish_stream' THEN p.oid='project_meta.finish_stream(text,text,text)'::regprocedure
    ELSE false END
AND NOT EXISTS (SELECT FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
                WHERE a.grantee<>p.proowner)
