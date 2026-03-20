#!/usr/bin/env bash
# Safe Cloud Run deploy helper for GuardianAI
# Usage: ./scripts/deploy-cloudrun.sh PROJECT_ID [GITHUB_TOKEN] [GEMINI_API_KEY]
# This script is conservative: it sets DEMO_FALLBACK=true, min_instances=0, max_instances=1, memory=256Mi

set -euo pipefail
PROJECT_ID=${1:-}
GITHUB_TOKEN=${2:-}
GEMINI_API_KEY=${3:-}
REGION="us-central1"
IMAGE="gcr.io/${PROJECT_ID}/guardianai:latest"
SERVICE_NAME="guardianai"

if [ -z "$PROJECT_ID" ]; then
  echo "Usage: $0 PROJECT_ID [GITHUB_TOKEN] [GEMINI_API_KEY]"
  exit 1
fi

echo "==> Ensure required APIs are enabled"
gcloud services enable run.googleapis.com cloudbuild.googleapis.com secretmanager.googleapis.com --project="$PROJECT_ID"

# Optionally create secrets if values were provided
if [ -n "$GITHUB_TOKEN" ]; then
  echo "==> Creating GITHUB_TOKEN secret"
  echo -n "$GITHUB_TOKEN" | gcloud secrets create GITHUB_TOKEN --data-file=- --project="$PROJECT_ID" || echo "secret may already exist"
fi
if [ -n "$GEMINI_API_KEY" ]; then
  echo "==> Creating GEMINI_API_KEY secret"
  echo -n "$GEMINI_API_KEY" | gcloud secrets create GEMINI_API_KEY --data-file=- --project="$PROJECT_ID" || echo "secret may already exist"
fi

echo "==> Building container and pushing to GCR"
gcloud builds submit --tag "$IMAGE" --project="$PROJECT_ID"

echo "==> Deploying to Cloud Run (safe defaults: scale-to-zero, max-instances=1, memory=256Mi)"
# Deploy with demo fallback enabled so model calls won't accidentally spend credits
DEPLOY_CMD=(gcloud run deploy "$SERVICE_NAME" \
  --image "$IMAGE" \
  --platform managed \
  --region "$REGION" \
  --allow-unauthenticated \
  --memory 256Mi \
  --min-instances 0 \
  --max-instances 1 \
  --set-env-vars DEMO_FALLBACK=true,VITE_VERTEX_PROJECT_ID="$PROJECT_ID",VITE_VERTEX_LOCATION="$REGION")

# If secrets exist, attach them
SECRETS_ARGS=()
if gcloud secrets describe GITHUB_TOKEN --project="$PROJECT_ID" >/dev/null 2>&1; then
  SECRETS_ARGS+=(--set-secrets GITHUB_TOKEN=GITHUB_TOKEN:latest)
fi
if gcloud secrets describe GEMINI_API_KEY --project="$PROJECT_ID" >/dev/null 2>&1; then
  SECRETS_ARGS+=(--set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest)
fi

if [ ${#SECRETS_ARGS[@]} -gt 0 ]; then
  DEPLOY_CMD+=("${SECRETS_ARGS[@]}")
fi

# Run deploy
echo "Running: ${DEPLOY_CMD[*]}"
# shellcheck disable=SC2086
${DEPLOY_CMD[*]} --project="$PROJECT_ID"

echo "==> Deployment complete. To test:"
echo "  curl -X POST https://$(gcloud run services describe $SERVICE_NAME --region=$REGION --format='value(status.url)' --project=$PROJECT_ID)/scan -H 'Content-Type: application/json' -d '{"repoUrl":"https://github.com/githubtraining/hellogitworld","dryRun":true}'"

echo "Note: DEMO_FALLBACK=true to protect credits — set DEMO_FALLBACK=false only when you have sufficient quota/billing enabled."
