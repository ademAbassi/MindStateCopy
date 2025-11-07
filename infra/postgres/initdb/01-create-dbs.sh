#!/bin/bash
set -e

# Creates DB if it doesn't exist (must run outside a transaction)
exists_db () {
  psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "SELECT 1 FROM pg_database WHERE datname='$1'" | grep -q 1
}

create_db () {
  DB_NAME="$1"
  OWNER="$2"
  if exists_db "$DB_NAME"; then
    echo "Database '$DB_NAME' already exists, skipping."
  else
    echo "Creating database '$DB_NAME' owned by '$OWNER'..."
    psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "CREATE DATABASE \"$DB_NAME\" OWNER \"$OWNER\" TEMPLATE template0 ENCODING 'UTF8';"
  fi
}

create_db keycloak keycloak
create_db mindstate mindstate
