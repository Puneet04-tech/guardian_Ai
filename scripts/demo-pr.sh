#!/usr/bin/env bash
set -euo pipefail

REPO_URL="$1"
if [ -z "$REPO_URL" ]; then
  echo "Usage: $0 <repoUrl>"
  exit 1
fi

echo "Triggering scan + PR for $REPO_URL..."
resp=$(curl -s -X POST http://localhost:4002/scan \
  -H "Content-Type: application/json" \
  -d "{\"repoUrl\":\"$REPO_URL\",\"dryRun\":false}")

echo "$resp" | jq .
pr=$(echo "$resp" | jq -r '.pr.html_url // .html_url // empty')
if [ -n "$pr" ]; then
  echo "PR created: $pr"
else
  echo "No PR URL returned." >&2
fi
