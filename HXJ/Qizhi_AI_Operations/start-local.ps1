$ErrorActionPreference = 'Stop'
$appRoot = $PSScriptRoot
$nodeExe = (Get-Command node).Source
$logDir = Join-Path $appRoot '.local'
New-Item -ItemType Directory -Path $logDir -Force | Out-Null
foreach ($service in @(@{Port=5180;Dir='server';Args=@('--env-file-if-exists=.env','http.mjs')},@{Port=5174;Dir='frontend';Args=@('node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5174','--strictPort')})) {
  $listener = Get-NetTCPConnection -LocalPort $service.Port -State Listen -ErrorAction SilentlyContinue
  if ($listener) { Write-Output "Port $($service.Port) already active; existing process retained."; continue }
  Start-Process -FilePath $nodeExe -ArgumentList $service.Args -WorkingDirectory (Join-Path $appRoot $service.Dir) -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logDir "$($service.Port).log") -RedirectStandardError (Join-Path $logDir "$($service.Port).error.log")
}
Write-Output 'Preview: http://127.0.0.1:5174/  API health: http://127.0.0.1:5180/api/health'
