# Starts JustOne (backend and frontend) if it is not running yet, then opens it in the browser.
# The two servers run in minimised windows. Close those windows to stop the app.
# What happened is written to scripts/start.log, which helps when nothing seems to start.

$root = Split-Path -Parent $PSScriptRoot
$log = Join-Path $PSScriptRoot 'start.log'

# Fixed ports. 5173-5175 are often taken by other projects, so the frontend gets its own port and
# --strictPort makes Vite fail loudly instead of silently moving to another one. The backend
# stays on 5250, the address the frontend expects (src/config.js); its CORS policy accepts any
# localhost port in development.
$backendPort = 5250
$frontendPort = 5290

function Write-Log($text) {
  "$(Get-Date -Format 's')  $text" | Add-Content -Path $log -Encoding utf8
}

function Test-Port($port) {
  [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

function Wait-Port($port, $seconds = 90) {
  $until = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $until) {
    if (Test-Port $port) { return $true }
    Start-Sleep -Milliseconds 400
  }
  return $false
}

function Start-Server($name, $folder, $command, $port) {
  if (Test-Port $port) { Write-Log "$name already runs on port $port"; return }
  # cmd /k keeps the window open, so an error message stays readable
  Write-Log "starting $name in $folder on port $port"
  Start-Process cmd.exe -ArgumentList '/k', "title JustOne $name && $command" -WorkingDirectory (Join-Path $root $folder) -WindowStyle Minimized
}

try {
  if (-not (Get-Command dotnet -ErrorAction SilentlyContinue)) { throw 'dotnet was not found. Install the .NET SDK from https://dotnet.microsoft.com/download and try again.' }
  if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw 'npm was not found. Install Node.js from https://nodejs.org and try again.' }
  if (-not (Test-Path (Join-Path $root 'vue-frontend\node_modules'))) { throw 'The frontend packages are not installed. Run npm install in the vue-frontend folder.' }

  $dbPath = Join-Path $root 'asp-backend\justone.db'
  if (-not (Test-Path $dbPath)) {
    Write-Log 'justone.db missing, applying migrations first'
    Push-Location (Join-Path $root 'asp-backend')
    dotnet ef database update *>> $log
    Pop-Location
  }

  Start-Server 'backend' 'asp-backend' 'dotnet run' $backendPort
  Start-Server 'frontend' 'vue-frontend' "npm run dev -- --port $frontendPort --strictPort" $frontendPort

  if ((Wait-Port $backendPort) -and (Wait-Port $frontendPort)) {
    $url = "http://localhost:$frontendPort"
    Write-Log "up, opening $url"
    Start-Process $url
  } else {
    throw "JustOne did not start within 90 seconds. Open the two minimised windows to see the error - port $backendPort (backend) or $frontendPort (frontend) may be in use by another program."
  }
} catch {
  Write-Log "failed: $($_.Exception.Message)"
  Add-Type -AssemblyName PresentationFramework
  [void][System.Windows.MessageBox]::Show("$($_.Exception.Message)`n`nDetails: $log", 'JustOne')
}
