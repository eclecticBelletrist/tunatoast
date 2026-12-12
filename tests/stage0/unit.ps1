param([string]$File)
$src = Get-Content $File -Raw -Encoding UTF8
$ast = [System.Management.Automation.Language.Parser]::ParseInput($src, [ref]$null, [ref]$null)
$skip = 'Await', 'Find-Session', 'Read-Cover'
foreach ($f in $ast.FindAll({ $args[0] -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $false)) {
  if ($f.Name -notin $skip) { . ([scriptblock]::Create(($f.Extent.Text -replace "\(\[Windows\.[A-Za-z.]+\]\)", '($null)'))) }
}
function Await($op, $type) { return $op }
function Read-Cover($p) { return $false }
$global:Track = @{ title = 'Song A'; artist = 'Artist'; album = 'Alb'; next = $true; pos = 30000; upd = [DateTimeOffset]::Now.AddSeconds(-2) }
function Find-Session {
  $s = [pscustomobject]@{ SourceAppUserModelId = 'Spotify.exe' }
  $s | Add-Member ScriptMethod TryGetMediaPropertiesAsync { [pscustomobject]@{ Title = $global:Track.title; Artist = $global:Track.artist; AlbumTitle = $global:Track.album; Thumbnail = $null } }
  $s | Add-Member ScriptMethod GetTimelineProperties { [pscustomobject]@{ Position = [TimeSpan]::FromMilliseconds($global:Track.pos); StartTime = [TimeSpan]::Zero; EndTime = [TimeSpan]::FromMilliseconds($(if ($global:Track.len) { $global:Track.len } else { 180000 })); LastUpdatedTime = $global:Track.upd } }
  $s | Add-Member ScriptMethod GetPlaybackInfo { [pscustomobject]@{ PlaybackStatus = 'Playing'; Controls = [pscustomobject]@{ IsNextEnabled = $global:Track.next; IsPreviousEnabled = $global:Track.next } } }
  return $s
}
$Utf8 = New-Object System.Text.UTF8Encoding($false)
$State = [ordered]@{ hasTrack = $false; playing = $false; title = ''; artist = ''; album = ''; durationMs = 0; positionMs = 0; art = 0; settingsRev = 1; source = 'windows'; links = $null; liked = $false }
$ArtBytes = $null; $ArtType = 'image/jpeg'; $ArtKey = ''; $ArtTries = 0; $ArtSince = [DateTime]::MinValue; $ArtLast = [DateTime]::MinValue
$LastKey = ''; $LastPlaying = $null; $LastApp = ''; $InAd = $false; $TailAt = $null; $StaleLogged = ''; $NewLen = $null; $NewLenAt = [DateTime]::MinValue
$Log = New-Object System.Collections.Generic.List[object]
$KeyAt = [DateTimeOffset]::MinValue
$fails = 0
function Poll($label) {
  try { Update-State; "{0}: hasTrack={1} title={2} pos={3}" -f $label, $State.hasTrack, $State.title, $State.positionMs }
  catch { $script:fails++; "{0}: THROWS {1}" -f $label, $_ }
}
Poll 'first read'
Poll 'second read'
$global:Track = @{ title = 'Song B'; artist = 'Artist'; album = 'Alb'; next = $true; pos = 0; upd = [DateTimeOffset]::Now.AddSeconds(-5) }
Poll 'after skip, stale timeline'
$global:Track.upd = [DateTimeOffset]::Now; $global:Track.pos = 1000
Start-Sleep -Milliseconds 300
Poll 'after skip, fresh timeline'
function Check($name, $ok) { if ($ok) { "ok   $name" } else { $script:fails++; "FAIL $name" } }
# an ad names an artist but has no album and no next/previous
$global:Track.album = ''; $global:Track.next = $false; Update-State
Check 'ad with an artist is hidden' (-not $State.hasTrack)
# between two ads the next track shows through for half a second, with its buttons still off
$global:Track.album = 'Alb'; Update-State
Check 'right after an ad a track with its buttons off is still the ad' (-not $State.hasTrack -and $State.ad.title -eq 'Song B')
$TailAt = [DateTime]::UtcNow.AddSeconds(-3); Update-State
Check 'but not for longer than 2 s' ($State.hasTrack -and -not $State.ad)
Check 'track with an album is kept although buttons are off' $State.hasTrack
$global:Track.album = ''; Update-State
$global:Track.album = 'Alb'; $global:Track.next = $true; Update-State
Check 'after an ad a track with its buttons on is shown at once' $State.hasTrack
$global:Track.next = $false
$global:Track.album = ''; $global:Track.next = $true; Update-State
Check 'no album with buttons on is held back' (-not $State.hasTrack)
$global:Track.next = $false; Update-State; $global:Track.next = $true
Check 'and is an ad when the buttons go off' (-not $State.hasTrack)
$HeldAt = [DateTime]::UtcNow.AddSeconds(-13); Update-State
Check 'after 12 s a track without an album is shown' $State.hasTrack
$global:Track.title = ''; Update-State
Check 'no title is no track' (-not $State.hasTrack)
# now-playing.txt follows the song, and empties when there is none
$NowFile = Join-Path ([System.IO.Path]::GetTempPath()) 'tt-unit-now.txt'; $NowText = $null
$global:Track.album = 'Alb'; $global:Track.title = 'Song C'; Update-State; Write-Now (Get-Song)
Check 'now-playing.txt has the song' ([System.IO.File]::ReadAllText($NowFile) -eq "Artist $([char]0x2014) Song C")
$global:Track.title = ''; Update-State; Write-Now (Get-Song)
Check 'now-playing.txt is emptied' ([System.IO.File]::ReadAllText($NowFile) -eq '')
Remove-Item $NowFile
# the cover: six quick tries, then one every 5 s for a minute
$global:Track.title = 'Song D'; 1..8 | ForEach-Object { Update-State }
Check 'six quick cover tries' ($ArtTries -eq 6)
$ArtLast = [DateTime]::UtcNow.AddSeconds(-6); Update-State
Check 'a later try after 5 s' ($ArtTries -eq 7)
$ArtLast = [DateTime]::UtcNow.AddSeconds(-6); $ArtSince = [DateTime]::UtcNow.AddSeconds(-61); Update-State
Check 'no tries after a minute' ($ArtTries -eq 7)
# the cover is read once more 2 s after a change: Windows can hand over the previous track's
function Read-Cover($p) { $script:ArtReads++; $script:ArtBytes = [byte[]]@(1); return $true }
$ArtReads = 0; $global:Track.title = 'Song E'; Update-State; Update-State
Check 'one cover read right after a change' ($ArtReads -eq 1)
$ArtSince = [DateTime]::UtcNow.AddSeconds(-3); Update-State; Update-State
Check 'one more after 2 s, then none' ($ArtReads -eq 2)
# Windows gives the next track's length a moment before its title
$global:Track.title = 'Song F'; $global:Track.len = 200000; Update-State
$global:Track.len = 150000; $global:Track.pos = 0; Update-State
Check 'a new length under the old title is not taken at once' ($State.durationMs -eq 200000 -and $State.positionMs -gt 0)
$global:Track.title = 'Song G'; Update-State
Check 'and comes with the new title' ($State.title -eq 'Song G' -and $State.durationMs -eq 150000)
$global:Track.len = 160000; Update-State; $NewLenAt = [DateTime]::UtcNow.AddSeconds(-2); Update-State
Check 'a length that stays is taken' ($State.durationMs -eq 160000)
# the same with Spicetify, where the sign is the player still buffering
function Spice($ad, $buffering) {
  $script:SpiceState = [pscustomobject]@{ ad = $ad; buffering = $buffering; hasTrack = (-not $ad); playing = $true; title = $(if ($ad) { 'Ad' } else { 'Song H' }); artist = 'Artist'; album = 'Alb'; durationMs = 180000; positionMs = 500; uri = 'spotify:track:h'; links = $null; liked = $false }
  $script:SpiceAt = [DateTime]::UtcNow; Update-FromSpice
}
Spice $true $false; Spice $false $true
Check 'spicetify: a buffering track right after an ad is still the ad' (-not $State.hasTrack -and $State.ad.title -eq 'Ad')
Spice $false $false
Check 'spicetify: and is shown once it plays' ($State.hasTrack -and -not $State.ad)
Spice $false $true
Check 'spicetify: buffering without an ad before hides nothing' $State.hasTrack
Spice $true $false; Spice $false $true; $TailAt = [DateTime]::UtcNow.AddSeconds(-3); Spice $false $true
Check 'spicetify: no longer than 2 s' $State.hasTrack
"FAILS=$fails"
$Log | ForEach-Object { "  log: " + $_.msg }
