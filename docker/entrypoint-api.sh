#!/bin/sh
set -eu

if [ "${AUTO_MIGRATE:-true}" = "true" ]; then
  echo "[entrypoint] Running TypeORM database migrations..."
  ./node_modules/.bin/tsx server/manage.ts migrate
fi

echo "[entrypoint] Starting Express API server on ${API_HOST:-0.0.0.0}:${API_PORT:-4000}..."
exec ./node_modules/.bin/tsx server/production.ts
