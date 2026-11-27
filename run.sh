#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

if [ ! -d ".venv" ]; then
  python3.12 -m venv .venv
  .venv/bin/pip install -r backend/requirements.txt
fi

if [ ! -d "frontend/dist" ]; then
  if [ ! -d "frontend/node_modules" ]; then
    npm --prefix frontend install
  fi
  npm --prefix frontend run build
fi

export PYTHONPATH="$ROOT_DIR/backend"
PORT="${PORT:-8000}"
HOST="${HOST:-0.0.0.0}"

echo "Starting SENTINEL single-service server on http://127.0.0.1:${PORT}"
exec .venv/bin/uvicorn app.main:app --host "$HOST" --port "$PORT"
