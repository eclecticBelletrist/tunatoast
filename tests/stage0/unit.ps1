param([string]$File)
$src = Get-Content $File -Raw -Encoding UTF8
$ast = [System.Management.Automation.Language.Parser]::ParseInput($src, [ref]$null, [ref]$null)
$skip = 'Await', 'Find-Session', 'Read-Cover'
foreach ($f in $ast.FindAll({ $args[0] -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $false)) {
  if ($f.Name -notin $skip) { . ([scriptblock]::Create(($f.Extent.Text -replace "\(\[Windows\.[A-Za-z.]+\]\)", '($null)'))) }
}
function Await($op, $type) { return $op }
function Read-Cover($p) { return $false }
$global:Track = @{ title = 'Song A'; artist = 'Artist'; pos = 30000; upd = [DateTimeOffset]::Now.AddSeconds(-2) }
function Find-Session {
  $s = [pscustomobject]@{ SourceAppUserModelId = 'Spotify.exe' }
  $s | Add-Member ScriptMethod TryGetMediaPropertiesAsync { [pscustomobject]@{ Title = $global:Track.title; Artist = $global:Track.artist; AlbumTitle = 'Alb'; Thumbnail = $null } }
  $s | Add-Member ScriptMethod GetTimelineProperties { [pscustomobject]@{ Position = [TimeSpan]::FromMilliseconds($global:Track.pos); StartTime = [TimeSpan]::Zero; EndTime = [TimeSpan]::FromMinutes(3); LastUpdatedTime = $global:Track.upd } }
  $s | Add-Member ScriptMethod GetPlaybackInfo { [pscustomobject]@{ PlaybackStatus = 'Playing'; Controls = [pscustomobject]@{ IsNextEnabled = $true; IsPreviousEnabled = $true } } }
  return $s
}
$Utf8 = New-Object System.Text.UTF8Encoding($false)
$State = [ordered]@{ hasTrack = $false; playing = $false; title = ''; artist = ''; album = ''; durationMs = 0; positionMs = 0; art = 0; settingsRev = 1; source = 'windows'; links = $null; liked = $false }
$ArtBytes = $null; $ArtType = 'image/jpeg'; $ArtKey = ''; $ArtTries = 0
$LastKey = ''; $LastPlaying = $null; $LastApp = ''; $InAd = $false; $StaleLogged = ''
$Log = New-Object System.Collections.Generic.List[object]
$KeyAt = [DateTimeOffset]::MinValue
$fails = 0
function Poll($label) {
  try { Update-State; "{0}: hasTrack={1} title={2} pos={3}" -f $label, $State.hasTrack, $State.title, $State.positionMs }
  catch { $script:fails++; "{0}: THROWS {1}" -f $label, $_ }
}
Poll 'first read'
Poll 'second read'
$global:Track = @{ title = 'Song B'; artist = 'Artist'; pos = 0; upd = [DateTimeOffset]::Now.AddSeconds(-5) }
Poll 'after skip, stale timeline'
$global:Track.upd = [DateTimeOffset]::Now; $global:Track.pos = 1000
Start-Sleep -Milliseconds 300
Poll 'after skip, fresh timeline'
"FAILS=$fails"
$Log | ForEach-Object { "  log: " + $_.msg }
