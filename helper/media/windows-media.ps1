$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime

$managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$mediaType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and
  $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1

function Wait-WinRt($operation, [type]$resultType) {
  $task = $asTask.MakeGenericMethod($resultType).Invoke($null, @($operation))
  try {
    if (-not $task.Wait(2000)) { throw 'Timed out while accessing the Windows media session.' }
  } catch {
    if (-not $task.IsFaulted) { throw }
  }
  $task.GetAwaiter().GetResult()
}

function Get-SourceProcess([string]$id) {
  switch -Regex ($id) {
    '^Spotify(\.exe)?$|^SpotifyAB\.SpotifyMusic_' { return 'Spotify' }
    '^Chrome(\.exe)?$' { return 'chrome' }
    '^MSEdge(\.exe)?$' { return 'msedge' }
    '^Firefox(\.exe)?$' { return 'firefox' }
    '^VLC(\.exe)?$|^VideoLAN\.VLC_' { return 'vlc' }
    default { return $null }
  }
}

function Find-MediaSession($manager, $request) {
  $current = $manager.GetCurrentSession()
  $sessions = @($manager.GetSessions())
  if ($current) { $sessions = @($current) + $sessions }
  foreach ($session in $sessions) {
    if ($request.source -and $session.SourceAppUserModelId -ne $request.source) { continue }
    try { $track = Wait-WinRt ($session.TryGetMediaPropertiesAsync()) $mediaType }
    catch { continue }
    if (([string]$track.Title).Trim() -ne $request.title.Trim()) { continue }
    if ($request.artist -and $request.artist.Trim() -notin @(([string]$track.Artist).Trim(), ([string]$track.AlbumArtist).Trim())) { continue }
    return $session
  }
  return $null
}

function Open-SourceApp([string]$name) {
  if (-not $name) { return $false }
  $window = Get-Process -Name $name -ErrorAction SilentlyContinue | Where-Object MainWindowHandle -ne 0 | Select-Object -First 1
  if ($window) {
    $shell = New-Object -ComObject WScript.Shell
    try { if ($shell.AppActivate([int]$window.Id)) { return $true } }
    finally { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($shell) }
  }
  if ($name -eq 'Spotify') {
    Start-Process 'spotify:'
    return $true
  }
  return $false
}

function Invoke-MediaRequest($manager, $request) {
  $session = Find-MediaSession $manager $request
  if (-not $session) { return @{ ok = $false; capabilities = $null } }
  $playback = $session.GetPlaybackInfo()
  $timeline = $session.GetTimelineProperties()
  $length = [Math]::Max(0, ($timeline.EndTime - $timeline.StartTime).TotalMilliseconds)
  $source = Get-SourceProcess $session.SourceAppUserModelId
  $position = ($timeline.Position - $timeline.StartTime).TotalMilliseconds
  if ($playback.PlaybackStatus.ToString() -eq 'Playing' -and $length -gt 0) {
    $elapsed = ([DateTimeOffset]::UtcNow - $timeline.LastUpdatedTime).TotalMilliseconds
    if ($elapsed -gt 0 -and $elapsed -le $length) {
      $rate = if ($playback.PlaybackRate -gt 0) { $playback.PlaybackRate } else { 1 }
      $position += $elapsed * $rate
    }
  }
  $controls = $playback.Controls
  $capabilities = @{
    source = $session.SourceAppUserModelId
    play = [bool]$controls.IsPlayEnabled
    pause = [bool]$controls.IsPauseEnabled
    previous = [bool]$controls.IsPreviousEnabled
    next = [bool]$controls.IsNextEnabled
    open = [bool]$source
    seek = $controls.IsPlaybackPositionEnabled -and $length -gt 0
  }
  if ($request.action -eq 'status') {
    return @{
      ok = $true; capabilities = $capabilities; duration = $length
      position = [Math]::Min($length, [Math]::Max(0, $position))
      sample = '{0}:{1}:{2}' -f $timeline.LastUpdatedTime.UtcTicks, $timeline.Position.Ticks, $timeline.EndTime.Ticks
      rate = if ($playback.PlaybackRate -gt 0) { $playback.PlaybackRate } else { 1 }
      kind = [string]$playback.PlaybackType
    }
  }
  if (-not $capabilities[$request.command]) { return @{ ok = $false } }
  if ($request.command -eq 'open') { return @{ ok = (Open-SourceApp $source) } }
  $operation = switch ($request.command) {
    'play' { $session.TryPlayAsync() }
    'pause' { $session.TryPauseAsync() }
    'previous' { $session.TrySkipPreviousAsync() }
    'next' { $session.TrySkipNextAsync() }
    'seek' {
      $target = $timeline.StartTime + [TimeSpan]::FromMilliseconds([Math]::Min($length, [double]$request.position))
      if ($timeline.MaxSeekTime -gt $timeline.MinSeekTime) {
        $target = [TimeSpan]::FromTicks([Math]::Max($timeline.MinSeekTime.Ticks, [Math]::Min($timeline.MaxSeekTime.Ticks, $target.Ticks)))
      }
      $session.TryChangePlaybackPositionAsync($target.Ticks)
    }
  }
  return @{ ok = (Wait-WinRt $operation ([bool])) }
}

$sessionManager = $null
while ($null -ne ($line = [Console]::ReadLine())) {
  try {
    $request = $line | ConvertFrom-Json
    if ($null -eq $sessionManager) {
      $sessionManager = Wait-WinRt ($managerType::RequestAsync()) $managerType
    }
    $result = Invoke-MediaRequest $sessionManager $request
  } catch {
    $sessionManager = $null
    [Console]::Error.WriteLine($_.Exception.GetBaseException().Message)
    $result = @{ ok = $false; unavailable = $true }
  }
  $result.id = $request.id
  [Console]::WriteLine(($result | ConvertTo-Json -Depth 4 -Compress))
}
