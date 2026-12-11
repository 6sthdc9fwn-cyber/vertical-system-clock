$ErrorActionPreference = 'Stop'
$node = (Get-Command node.exe).Source
$script = Join-Path $PSScriptRoot 'bridge.js'
$process = Start-Process -FilePath $node -ArgumentList ('"{0}"' -f $script) -WorkingDirectory $PSScriptRoot `
  -WindowStyle Hidden -RedirectStandardOutput (Join-Path $PSScriptRoot 'helper.out.log') `
  -RedirectStandardError (Join-Path $PSScriptRoot 'helper.log') -Wait -PassThru
exit $process.ExitCode
