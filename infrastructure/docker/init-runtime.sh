#!/bin/sh
set -eu
# Executed by the official image only on an empty data volume.
# psql variable quoting (:'...') prevents SQL injection through the password.
psql -X --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -v ON_ERROR_STOP=1 <<'SQL'
\getenv runtime_password CREDITFLOW_RUNTIME_PASSWORD
\if :{?runtime_password}
CREATE ROLE creditflow_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'runtime_password';
REVOKE CONNECT ON DATABASE creditflow FROM PUBLIC;
GRANT CONNECT ON DATABASE creditflow TO creditflow_runtime;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO creditflow_runtime;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM creditflow_runtime;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM creditflow_runtime;
\else
\echo 'Runtime password required'
\quit 1
\endif
SQL
