#!/usr/bin/env bash
set -euo pipefail

# Usage: ./scripts/publish_pages.sh
# Builds the frontend and publishes the dist/spa folder to Cloudflare Pages using wrangler.

if ! command -v wrangler >/dev/null 2>&1; then
  echo "Error: wrangler not found. Install with: npm i -g wrangler"
  exit 1
fi

# Build frontend
echo "Building frontend..."
# Build frontend (inject VITE_API_BASE_URL if provided)
if [ -z "${VITE_API_BASE_URL:-}" ]; then
  npm run build:client
else
  echo "Building with VITE_API_BASE_URL=${VITE_API_BASE_URL}"
  VITE_API_BASE_URL="$VITE_API_BASE_URL" npm run build:client
fi

# Publish to Pages
PROJECT_NAME="melhorcarro-pages"
echo "Publishing dist/spa to Cloudflare Pages as project: $PROJECT_NAME"
wrangler pages publish dist/spa --project-name "$PROJECT_NAME"

echo "Published. The command output above includes the pages URL."

exit 0
