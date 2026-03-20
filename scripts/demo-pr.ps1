param(
  [string]$repoUrl
)

if (-not $repoUrl) {
  Write-Host "Usage: .\demo-pr.ps1 <repoUrl>"
  exit 1
}

$uri = 'http://localhost:4002/scan'
$body = @{ repoUrl = $repoUrl; dryRun = $false } | ConvertTo-Json
Write-Host "Triggering scan + PR for $repoUrl"
try {
  $res = Invoke-RestMethod -Uri $uri -Method Post -ContentType 'application/json' -Body $body -TimeoutSec 300
  if ($res.pr) { $pr = $res.pr } else { $pr = $res }
  if ($pr.html_url) {
    Write-Host "PR created: $($pr.html_url)"
  } else {
    Write-Host "Response:"; $res | ConvertTo-Json -Depth 5
  }
} catch {
  Write-Host "Error: $($_.Exception.Message)"
  if ($_.Exception.Response) {
    try {
      $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
      Write-Host "Body:"; Write-Host $reader.ReadToEnd()
    } catch {}
  }
  exit 1
}
