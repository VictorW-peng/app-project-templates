SELECT c.relname AS table_name,
       string_agg(a.attname::text || ' ' || pg_catalog.format_type(a.atttypid,a.atttypmod)
       || CASE WHEN a.attnotnull THEN ' NOT NULL' ELSE '' END
       || CASE WHEN a.atthasdef THEN ' DEFAULT' ELSE '' END
       || CASE a.attidentity WHEN 'a' THEN ' ALWAYS' WHEN 'd' THEN ' IDENTITY' ELSE '' END
       || CASE WHEN a.attgenerated <> '' THEN ' GENERATED' ELSE '' END, ', ' ORDER BY a.attnum) AS columns
FROM pg_catalog.pg_class c
JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid
WHERE n.nspname=? AND c.relkind IN ('r','p') AND a.attnum>0 AND NOT a.attisdropped
GROUP BY c.relname ORDER BY c.relname
