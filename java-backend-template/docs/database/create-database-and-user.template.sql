#!/usr/bin/env bash
set -euo pipefail

# 通过 Docker 创建 PostgreSQL 业务账号和数据库；仅由 DBA 手工执行。
# 保留 .sql 文件名，但本文件包含 Bash 命令，使用 bash 执行，不直接导入 SQL 客户端。
# 执行前确认 PostgreSQL 容器名 base-postgres，并替换 REPLACE_WITH_DB_PASSWORD。
# 真实密码不得提交到仓库；不删除、不覆盖已有账号或数据库。
# CREATE DATABASE 不允许放入事务；建库失败时可能已创建账号，由 DBA 核实后处理。

docker exec -i base-postgres psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres <<'SQL'
CREATE USER java_backend_template_local WITH PASSWORD 'REPLACE_WITH_DB_PASSWORD';
CREATE DATABASE java_backend_template_local OWNER java_backend_template_local;
SQL
