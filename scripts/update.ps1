<#
.SYNOPSIS
  Actualización completa: ingesta INDEC/BCRA/externas -> stores -> publicación del
  dashboard (push a GitHub). Pensado para el Programador de tareas de Windows
  (ver scripts/schedule-windows.ps1) o ejecución manual.

.DESCRIPTION
  - Ejecuta `npm run data:refresh` (con un reintento), `monetary:refresh`, `combustibles:refresh`
    e `ipconline:refresh`; cada falla conserva el último dato válido del store.
  - Google Sheets ya no se sincroniza (decisión 2026-12-22: no se usan).
  - Escribe un log por día en data/runs/update-AAAA-MM-DD.log (sin secretos).
  - El lock de la ingesta evita corridas simultáneas incompatibles.
  - Si el repositorio tiene remoto "origin", sube los cambios de data/ (commit +
    push); GitHub Actions regenera y publica el dashboard (.github/workflows/pages.yml).
    Desactivar con -SkipPublish o con la variable PUBLISH_GITHUB=0.
  - Código de salida: 0 OK, 1 falla de ingesta, 3 falla de publicación, 4 falla BCRA,
    5 falla de combustibles, 6 falla del IPC online (2 ya no se usa: era Google Sheets).
#>
param(
  [switch]$SkipPublish,
  [switch]$Full
)
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
New-Item -ItemType Directory -Force -Path (Join-Path $root 'data/runs') | Out-Null
$log = Join-Path $root ("data/runs/update-{0}.log" -f (Get-Date -Format 'yyyy-MM-dd'))

function Log([string]$msg) {
  $line = "{0}  {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $msg
  Add-Content -Path $log -Value $line -Encoding utf8
  Write-Output $line
}

Log "=== Inicio de actualización ==="
# La salida de npm se redirige vía cmd.exe para que el log quede en UTF-8 (Windows
# PowerShell 5 escribe "*>>" en UTF-16 y envuelve stderr como NativeCommandError).
$refreshCmd = 'npm.cmd run data:refresh' + $(if ($Full) { ' -- --full' } else { '' })
cmd.exe /d /c "$refreshCmd >> `"$log`" 2>&1"
$refreshCode = $LASTEXITCODE
Log "data:refresh terminó con código $refreshCode"
# Caídas transitorias de la API (p. ej. HTTP 503 PGRST002, 2026-11-11) o un crash del
# proceso (2026-11-10): un segundo intento a los 10 minutos suele alcanzar.
if ($refreshCode -ne 0) {
  Log "data:refresh: se reintenta en 10 minutos"
  Start-Sleep -Seconds 600
  cmd.exe /d /c "$refreshCmd >> `"$log`" 2>&1"
  $refreshCode = $LASTEXITCODE
  Log "data:refresh (segundo intento) terminó con código $refreshCode"
}

$monetaryCmd = 'npm.cmd run monetary:refresh' + $(if ($Full) { ' -- --full' } else { '' })
cmd.exe /d /c "$monetaryCmd >> `"$log`" 2>&1"
$monetaryCode = $LASTEXITCODE
Log "monetary:refresh terminó con código $monetaryCode"

$fuelCmd = 'npm.cmd run combustibles:refresh' + $(if ($Full) { ' -- --full' } else { '' })
cmd.exe /d /c "$fuelCmd >> `"$log`" 2>&1"
$fuelCode = $LASTEXITCODE
Log "combustibles:refresh terminó con código $fuelCode (solo dashboard)"
# IPC online propio (CSV local del pipeline «IPC online», ≈12–13 h). Solo dashboard.
cmd.exe /d /c "npm.cmd run ipconline:refresh >> `"$log`" 2>&1"
$ipcOnlineCode = $LASTEXITCODE
Log "ipconline:refresh terminó con código $ipcOnlineCode (solo dashboard)"

$publishCode = 0
$hasOrigin = $false
cmd.exe /d /c "git remote get-url origin >nul 2>&1"
if ($LASTEXITCODE -eq 0) { $hasOrigin = $true }
if (-not $SkipPublish -and $env:PUBLISH_GITHUB -ne '0' -and $hasOrigin) {
  cmd.exe /d /c "git add data/store data/monetary data/combustibles data/ipc-online >> `"$log`" 2>&1"
  $publishCode = $LASTEXITCODE
  if ($publishCode -eq 0) {
    cmd.exe /d /c "git diff --cached --quiet -- data/store data/monetary data/combustibles data/ipc-online"
    $diffCode = $LASTEXITCODE
    if ($diffCode -eq 1) {
      $msg = "datos: actualización {0}" -f (Get-Date -Format 'yyyy-MM-dd')
      cmd.exe /d /c "git commit -m `"$msg`" -- data/store data/monetary data/combustibles data/ipc-online >> `"$log`" 2>&1"
      $publishCode = $LASTEXITCODE
    } elseif ($diffCode -ne 0) {
      $publishCode = $diffCode
    } else {
      Log "publicación: sin cambios nuevos en data/store"
    }
  }
  # Reintentar también commits pendientes de una corrida cuyo push haya fallado.
  if ($publishCode -eq 0) {
    cmd.exe /d /c "git push origin HEAD >> `"$log`" 2>&1"
    $publishCode = $LASTEXITCODE
    Log "publicación (git push) terminó con código $publishCode"
  } else {
    Log "publicación: no se pudo preparar el commit (código $publishCode)"
  }
} elseif (-not $hasOrigin) {
  Log "publicación: omitida (el repositorio no tiene remoto origin)"
}

if ($refreshCode -ne 0) { Log "=== Fin con fallas de ingesta (se conservaron los últimos datos válidos) ==="; exit 1 }
if ($monetaryCode -ne 0) { Log "=== Fin con fallas BCRA; datos anteriores conservados ==="; exit 4 }
if ($fuelCode -ne 0) { Log "=== Fin con fallas en combustibles; datos anteriores conservados ==="; exit 5 }
if ($ipcOnlineCode -ne 0) { Log "=== Fin con fallas en el IPC online; datos anteriores conservados ==="; exit 6 }
if ($publishCode -ne 0) { Log "=== Fin con falla al publicar en GitHub (datos actualizados OK) ==="; exit 3 }
Log "=== Fin OK ==="
exit 0
