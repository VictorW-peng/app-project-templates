-- Registered Agent domains have a single Alembic stream with the same name.
SELECT d.schema_name, s.revision, s.baseline, s.requires_framework
FROM project_meta.managed_domain d
LEFT JOIN project_meta.revision_stream s ON s.schema_name=d.schema_name
WHERE d.service_id='agent' AND d.domain_id=d.schema_name AND d.engine='alembic'
AND s.stream_id=d.schema_name AND s.history_schema=d.schema_name AND s.history_table='alembic_version'
AND s.state='ready' AND s.revision=s.target
