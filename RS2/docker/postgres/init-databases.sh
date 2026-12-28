#!/bin/bash
set -e
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    SELECT 'CREATE DATABASE management' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'management')\gexec
    SELECT 'CREATE DATABASE waiter' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'waiter')\gexec
    SELECT 'CREATE DATABASE kitchen' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'kitchen')\gexec
EOSQL