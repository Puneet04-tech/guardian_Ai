param(
  [Parameter(Mandatory=$true)][string]$ProjectId,
  [string]$GitHubToken,
  [string]$GeminiKey
)

Write-Host "==> Enabling required APIs"
gcloud services enable run.googleapis.com cloudbuild.googleapis.com secretmanager.googleapis.com --project=$ProjectId

if ($GitHubToken) {
  Write-Host "==> Creating/Updating GITHUB_TOKEN secret"
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($GitHubToken)
  $tmp = [IO.Path]::GetTempFileName()
  [IO.File]::WriteAllBytes($tmp, $bytes)
  gcloud secrets create GITHUB_TOKEN --data-file=$tmp --project=$ProjectId -q || Write-Host "Secret may already exist"
  Remove-Item $tmp -Force
}
if ($GeminiKey) {
  Write-Host "==> Creating/Updating GEMINI_API_KEY secret"
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($GeminiKey)
  $tmp = [IO.Path]::GetTempFileName()
  [IO.File]::WriteAllBytes($tmp, $bytes)
  gcloud secrets create GEMINI_API_KEY --data-file=$tmp --project=$ProjectId -q || Write-Host "Secret may already exist"
  Remove-Item $tmp -Force
}

Write-Host "==> Building container"
$tag = "gcr.io/$ProjectId/guardianai:latest"
gcloud builds submit --tag $tag --project=$ProjectId

Write-Host "==> Deploying to Cloud Run (safe defaults)"
$service = "guardianai"
$region = "us-central1"
$deployArgs = @(
  "run deploy $service",
  "--image $tag",
  "--platform managed",
  "--region $region",
  "--allow-unauthenticated",
  "--memory 256Mi",
  "--min-instances 0",
  "--max-instances 1",
  "--set-env-vars DEMO_FALLBACK=true,VITE_VERTEX_PROJECT_ID=$ProjectId,VITE_VERTEX_LOCATION=$region"
)

# Attach secrets if they exist
if ((gcloud secrets describe GITHUB_TOKEN --project=$ProjectId -q) -ne $null) { $deployArgs += "--set-secrets GITHUB_TOKEN=GITHUB_TOKEN:latest" }
if ((gcloud secrets describe GEMINI_API_KEY --project=$ProjectId -q) -ne $null) { $deployArgs += "--set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest" }

$cmd = $deployArgs -join ' '
Write-Host "Running: $cmd"
Invoke-Expression $cmd

Write-Host "Deployment complete. Example test (dry-run):"
$serviceUrl = gcloud run services describe guardianai --region=$region --format='value(status.url)' --project=$ProjectId
Write-Host "curl -X POST $serviceUrl/scan -H 'Content-Type: application/json' -d '{"repoUrl":"https://github.com/githubtraining/hellogitworld","dryRun":true}'"
