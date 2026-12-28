-- Disposable single-login protocol fixture. Not an application migration.
INSERT INTO project_meta.database_owner
    (project_id, environment, instance_id, database_name, database_id)
    VALUES ('quality-hub','local','sample-instance',current_database(),'40000000-0000-4000-8000-000000000001');
INSERT INTO project_meta.managed_domain
    (schema_name,database_id,service_id,domain_id,engine,migration_role,runtime_role)
    SELECT 'app',database_id,'python-backend','application','alembic',session_user,session_user
    FROM project_meta.database_owner;
SELECT project_meta.begin_stream('app','framework','app','alembic_version','001',NULL,'001',NULL,
    '[{"kind":"table","object_name":"example"}]'::jsonb);
-- In a real deployment only finish after tool history, structure, and grants have been verified.
SELECT project_meta.finish_stream('app','framework','001');
