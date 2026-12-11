param([switch]$Remove)

$ErrorActionPreference = 'Stop'
$taskName = 'Vertical System Clock - Media'
$target = Join-Path $env:LOCALAPPDATA 'VerticalSystemClockMedia'
$task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue

if ($Remove) {
  if ($task) {
    Stop-ScheduledTask -TaskName $taskName
    Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
  }
  $bridgePath = [regex]::Escape((Join-Path $target 'bridge.js'))
  $listener = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 47812 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($listener) {
    $process = Get-CimInstance Win32_Process -Filter ('ProcessId = {0}' -f $listener.OwningProcess)
    if ($process.Name -eq 'node.exe' -and $process.CommandLine -match ('(?:^|\s)"{0}"(?:\s|$)' -f $bridgePath)) {
      Stop-Process -Id $listener.OwningProcess -ErrorAction SilentlyContinue
    }
  }
  Write-Host 'Automatic startup for the media helper was removed.'
  exit 0
}

$node = (Get-Command node.exe -ErrorAction Stop).Source
$version = & $node --version
if ($version -notmatch '^v(\d+)\.' -or [int]$Matches[1] -lt 18) {
  throw 'Install Node.js 18 or later before setting up the optional media helper.'
}
New-Item -Path $target -ItemType Directory -Force | Out-Null
foreach ($name in @('bridge.js', 'windows-media.ps1', 'run.ps1')) {
  Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination $target -Force
}

$pairingFile = Join-Path $target 'pairing.txt'
if (-not (Test-Path -LiteralPath $pairingFile)) {
  $bytes = New-Object byte[] 32
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($bytes) }
  finally { $rng.Dispose() }
  $pairing = [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
  [IO.File]::WriteAllText($pairingFile, $pairing, [Text.Encoding]::ASCII)
}

$user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$runner = Join-Path $target 'run.ps1'
$arguments = '-NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "{0}"' -f $runner
$action = New-ScheduledTaskAction -Execute (Join-Path $PSHOME 'powershell.exe') -Argument $arguments -WorkingDirectory $target
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$options = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew `
  -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Principal $principal -Settings $options `
  -Description 'Starts the optional Vertical System Clock media helper at sign-in.' -Force | Out-Null
if ($task.State -ne 'Running') { Start-ScheduledTask -TaskName $taskName }

Write-Host 'Copy this code into the wallpaper setting named Media helper pairing code:'
Write-Host ((Get-Content -LiteralPath $pairingFile -Raw).Trim())
