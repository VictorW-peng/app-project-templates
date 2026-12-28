"""Business history is isolated from the framework on the checked connection."""
from alembic import context

connection = context.config.attributes["connection"]
if connection.dialect.name != "postgresql" or not connection.in_transaction():
    raise RuntimeError("Expected a checked PostgreSQL transaction.")
context.configure(connection=connection, version_table_schema="app", version_table="alembic_business_version")
with context.begin_transaction():
    context.run_migrations()
