"""Alembic is allowed to use only the caller's checked transaction."""
from alembic import context

connection = context.config.attributes["connection"]
if connection.dialect.name != "postgresql" or not connection.in_transaction():
    raise RuntimeError("Expected a checked PostgreSQL transaction.")
context.configure(connection=connection, version_table_schema="app", version_table="alembic_version")
with context.begin_transaction():
    context.run_migrations()
