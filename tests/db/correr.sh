#!/usr/bin/env bash
# Crea una base vacía, aplica las imitaciones de Supabase, todas las migraciones
# y luego las pruebas SQL. Uso: DATABASE_URL=postgres://... bash tests/db/correr.sh
set -euo pipefail

raiz="$(cd "$(dirname "$0")/../.." && pwd)"
url="${DATABASE_URL:-postgres://postgres:postgres@localhost:5432/postgres}"
base="crearticulo_pruebas"

psql "$url" -v ON_ERROR_STOP=1 -q -c "drop database if exists $base" -c "create database $base"
url_prueba="${url%/*}/$base"

psql "$url_prueba" -v ON_ERROR_STOP=1 -q -t -f "$raiz/tests/db/stubs_supabase.sql"
for migracion in "$raiz"/supabase/migrations/*.sql; do
  echo "Migración: $(basename "$migracion")"
  psql "$url_prueba" -v ON_ERROR_STOP=1 -q -t -f "$migracion"
done
for prueba in "$raiz"/tests/db/prueba_*.sql; do
  echo "Prueba: $(basename "$prueba")"
  psql "$url_prueba" -v ON_ERROR_STOP=1 -q -t -f "$prueba"
done
echo "Pruebas de base de datos: todo bien"
