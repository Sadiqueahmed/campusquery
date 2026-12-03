#!/bin/sh
set -e

TARGET_DB="${DB_PATH:-/app/backend/student_data.db}"

# Seed database if not present
if [ ! -f "$TARGET_DB" ]; then
    echo "Initializing student database at $TARGET_DB..."
    cd /app/backend && python seed.py
fi

cd /app/backend
echo "Starting CampusQuery server on port 8000..."
exec uvicorn main:app --host 0.0.0.0 --port 8000
