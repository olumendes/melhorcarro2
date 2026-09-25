#!/usr/bin/env bash
set -euo pipefail

# Usage: ./scripts/publish_worker.sh
# This script publishes the Cloudflare Worker via wrangler, extracts the workers.dev URL
# and writes CF_WORKER_PUBLISH_URL into .env.worker (and prints export command).

if ! command -v wrangler >/dev/null 2>&1; then
  echo "Error: wrangler not found. Install with: npm i -g wrangler"
  exit 1
fi

echo "Publishing Cloudflare Worker (wrangler)..."
# Prefer `wrangler deploy` for newer wrangler versions
if command -v wrangler >/dev/null 2>&1; then
  if OUT=$(wrangler deploy 2>&1); then
    :
  else
    # fallback to publish
    OUT=$(wrangler publish 2>&1 || true)
  fi
else
  echo "wrangler not found"
  exit 1
fi

echo "--- wrangler output ---"
echo "$OUT"

# Extract first workers.dev URL
URL=$(printf "%s" "$OUT" | grep -oE 'https?://[A-Za-z0-9._-]+workers.dev[^ ]*' | head -n 1 || true)

if [ -z "$URL" ]; then
  echo "Failed to detect workers.dev URL in wrangler output. Please check the output above."
  exit 1
fi

# Write env file
ENV_FILE=".env.worker"
echo "CF_WORKER_PUBLISH_URL=$URL" > "$ENV_FILE"

echo "Wrote $ENV_FILE with:"
cat "$ENV_FILE"

echo "To use this value in your shell now run (macOS / Linux):"
echo "  export CF_WORKER_PUBLISH_URL='$URL'"

echo "Or to persist for the local project, source the file before starting the server:"
echo "  source $ENV_FILE"

echo "If you run the server as a system service, add CF_WORKER_PUBLISH_URL to the service environment."

echo "Done. Worker URL: $URL"
exit 0
