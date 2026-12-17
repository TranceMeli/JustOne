# Runs all three test suites (backend, frontend, end-to-end), collects their results in one
# Allure report plus the JustOne test dashboard and opens it. Usage:
#   powershell -File scripts\run-all-tests.ps1            # run everything, then open the report
#   powershell -File scripts\run-all-tests.ps1 -NoOpen    # same, but only build the report
#   powershell -File scripts\run-all-tests.ps1 -SkipE2E   # skip the browser tests (no port 5250 needed)
# The exit code is 0 only when every suite passed.

param(
  [switch]$NoOpen,
  [switch]$SkipE2E
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$results = Join-Path $root 'allure-results'
$coverageBackend = Join-Path $root 'coverage-backend'
$allureCli = Join-Path $root 'vue-frontend\node_modules\allure\cli.js'

function Test-Port($port) {
  [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

function Invoke-Suite($name, $folder, [scriptblock]$command) {
  Write-Host "`n=== $name ===" -ForegroundColor Cyan
  Push-Location (Join-Path $root $folder)
  # Out-Host keeps the test output on screen instead of mixing it into the returned exit code.
  try { & $command | Out-Host; $code = $LASTEXITCODE } finally { Pop-Location }
  Write-Host "$name finished with exit code $code" -ForegroundColor $(if ($code -eq 0) { 'Green' } else { 'Red' })
  return $code
}

if (-not (Test-Path $allureCli)) { throw 'Allure is not installed. Run npm install in the vue-frontend folder.' }
if (-not $SkipE2E -and (Test-Port 5250)) {
  throw 'Port 5250 is in use (a running JustOne backend?). Close it first - the end-to-end tests start their own backend - or pass -SkipE2E.'
}

# Fresh results every run. The history file is kept, it is what makes the trends.
if (Test-Path $results) { Remove-Item $results -Recurse -Force }
if (Test-Path $coverageBackend) { Remove-Item $coverageBackend -Recurse -Force }
New-Item -ItemType Directory $results | Out-Null

# What the report shows under "Environment".
$commit = (git -C $root rev-parse --short HEAD 2>$null)
@(
  "OS=$([System.Environment]::OSVersion.VersionString)",
  ".NET=$(dotnet --version)",
  "Node=$(node --version)",
  "Browser=Chromium (Playwright)",
  "Commit=$commit"
) | Set-Content -Path (Join-Path $results 'environment.properties') -Encoding utf8

$env:ALLURE = '1'
# Allure.Xunit reads its results folder from a config file named in this variable.
$xunitConfig = Join-Path ([System.IO.Path]::GetTempPath()) 'justone-allure-xunit.json'
(@{ allure = @{ directory = $results.Replace('\', '/') } } | ConvertTo-Json -Compress) | Set-Content -Path $xunitConfig -Encoding ascii
$env:ALLURE_CONFIG = $xunitConfig

$failed = @()
if ((Invoke-Suite 'Backend (xUnit)' 'tests\JustOne.Tests' { dotnet test --settings allure.runsettings --collect:'XPlat Code Coverage' --results-directory $coverageBackend }) -ne 0) { $failed += 'backend' }
if ((Invoke-Suite 'Frontend (Vitest)' 'vue-frontend' { npx vitest run --coverage }) -ne 0) { $failed += 'frontend' }
if (-not $SkipE2E) {
  if ((Invoke-Suite 'End-to-end (Playwright)' 'vue-frontend' { npx playwright test }) -ne 0) { $failed += 'end-to-end' }
}

Write-Host "`n=== Allure report ===" -ForegroundColor Cyan
Push-Location $root
try {
  node $allureCli generate --clean
  # Our own dashboard pages go into the same folder, so they must be built after the clean.
  node scripts\test-dashboard.mjs
  if (-not $NoOpen) {
    Start-Process 'http://localhost:5310'
    Write-Host 'Dashboard on http://localhost:5310 - stop the server with Ctrl+C.' -ForegroundColor Cyan
    node scripts\serve-report.mjs
  }
} finally { Pop-Location }

if ($failed.Count -gt 0) {
  Write-Host "Failed: $($failed -join ', ')" -ForegroundColor Red
  exit 1
}
Write-Host 'All suites passed.' -ForegroundColor Green
exit 0
