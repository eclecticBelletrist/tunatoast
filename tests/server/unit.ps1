param([string]$File)
$src = Get-Content $File -Raw -Encoding UTF8
$ast = [System.Management.Automation.Language.Parser]::ParseInput($src, [ref]$null, [ref]$null)
$skip = 'Await', 'Start-Read', 'Find-Session', 'Read-Cover'
foreach ($f in $ast.FindAll({ $args[0] -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $false)) {
  if ($f.Name -notin $skip) { . ([scriptblock]::Create(($f.Extent.Text -replace "\(\[Windows\.[A-Za-z.]+\]\)", '($null)'))) }
}
$SpicePicture = [regex]::Match($src, "(?m)^\`$SpicePicture = '(.*)'").Groups[1].Value
# the helper is taken from server.ps1 itself, so the test checks the shipped definition
$wsDef = [regex]::Match($src, "(?m)^Add-Type -TypeDefinition '(public static class WsMask .*)'\s*$").Groups[1].Value
Add-Type -TypeDefinition $wsDef -ErrorAction SilentlyContinue
function Await($op, $type) { return $op }
function Start-Read($op, $type) { if ($global:Broken) { $t = New-Object 'System.Threading.Tasks.TaskCompletionSource[object]'; $t.SetException((New-Object Exception 'broker')); return $t.Task }; if ($global:Hang) { return (New-Object 'System.Threading.Tasks.TaskCompletionSource[object]').Task }; return [System.Threading.Tasks.Task]::FromResult([object]$op) }
function Read-Cover($p) { return $false }
$global:Track = @{ title = 'Song A'; artist = 'Artist'; album = 'Alb'; next = $true; pos = 30000; upd = [DateTimeOffset]::Now.AddSeconds(-2) }
function Find-Session {
  $s = [pscustomobject]@{ SourceAppUserModelId = 'Spotify.exe' }
  $s | Add-Member ScriptMethod TryGetMediaPropertiesAsync { [pscustomobject]@{ Title = $global:Track.title; Artist = $global:Track.artist; AlbumTitle = $global:Track.album; Thumbnail = $null } }
  $s | Add-Member ScriptMethod GetTimelineProperties { [pscustomobject]@{ Position = [TimeSpan]::FromMilliseconds($global:Track.pos); StartTime = [TimeSpan]::Zero; EndTime = [TimeSpan]::FromMilliseconds($(if ($global:Track.len) { $global:Track.len } else { 180000 })); LastUpdatedTime = $global:Track.upd } }
  $s | Add-Member ScriptMethod GetPlaybackInfo { [pscustomobject]@{ PlaybackStatus = 'Playing'; Controls = [pscustomobject]@{ IsNextEnabled = $global:Track.next; IsPreviousEnabled = $global:Track.next } } }
  $s | Add-Member ScriptMethod TryTogglePlayPauseAsync { -not $global:Refuse }
  return $s
}
$Utf8 = New-Object System.Text.UTF8Encoding($false)
$State = [ordered]@{ hasTrack = $false; playing = $false; title = ''; artist = ''; album = ''; durationMs = 0; positionMs = 0; art = 0; settingsRev = 1; source = 'windows'; links = $null; liked = $false }
$ArtBytes = $null; $ArtType = 'image/jpeg'; $ArtKey = ''; $ArtTries = 0; $ArtSince = [DateTime]::MinValue; $ArtLast = [DateTime]::MinValue
$LastKey = ''; $LastPlaying = $null; $LastApp = ''; $InAd = $false; $TailAt = $null; $StaleLogged = ''; $NewLen = $null; $NewLenAt = [DateTime]::MinValue
$Log = New-Object System.Collections.Generic.List[object]
$Problems = [ordered]@{}; $Ads = @{ count = 0; last = @() }; $CleanTitle = $true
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
# a media broker that does not answer must not hold the server: the read is picked up on a later poll
$global:Track.title = 'Song C'; $global:Track.album = 'Alb'; Update-State
$global:Hang = $true; $global:Track.title = 'Song D'
$sw = [Diagnostics.Stopwatch]::StartNew(); Update-State
Check 'a hung read returns at once and keeps the last track' ($sw.ElapsedMilliseconds -lt 500 -and $State.hasTrack -and $State.title -eq 'Song C')
$PropsAt = [DateTime]::UtcNow.AddSeconds(-4); $threw = $false; try { Update-State } catch { $threw = $true }
Check 'and is given up after 3 s' $threw
$global:Hang = $false; Update-State
Check 'the next read starts afresh' ($State.title -eq 'Song D')
$global:Broken = $true; $global:Track.title = 'Song E'; try { Update-State } catch { }
$global:Broken = $false; Update-State
Check 'a failed read is not kept' ($State.title -eq 'Song E')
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
# the cover is read again 0.4, 1 and 2 s after a change: Windows can hand over the previous track's
function Read-Cover($p) { $script:ArtReads++; $script:ArtBytes = [byte[]]@(1); return $true }
$ArtReads = 0; $global:Track.title = 'Song E'; Update-State; Update-State
Check 'one cover read right after a change' ($ArtReads -eq 1)
$ArtSince = [DateTime]::UtcNow.AddSeconds(-0.5); Update-State; Update-State
Check 'one more after 0.4 s' ($ArtReads -eq 2)
$ArtSince = [DateTime]::UtcNow.AddSeconds(-3); 1..4 | ForEach-Object { Update-State }
Check 'two more by 2 s, then none' ($ArtReads -eq 4)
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
$q = [pscustomobject]@{ title = 'After'; artist = 'N'; cover = 'https://i.scdn.co/image/abc' }
function SpiceNext($n, $ad = $false) { $script:SpiceState = [pscustomobject]@{ ad = $ad; hasTrack = (-not $ad); playing = $true; title = 'Song H'; artist = 'Artist'; durationMs = 180000; positionMs = 500; uri = 'spotify:track:h'; next = $n }; $script:SpiceAt = [DateTime]::UtcNow; Update-FromSpice }
function NextPic($url, $data = 'iVBORw0KGgo=', $mime = 'image/png') { $script:Spice = @{ seen = [DateTime]::UtcNow }; On-Spice (@{ type = 'nextcover'; url = $url; mime = $mime; data = $data } | ConvertTo-Json -Compress); $script:Spice = $null }
SpiceNext $q
Check 'next: title and artist at once, no picture before it has come' ($State.next.title -ceq 'After' -and $State.next.artist -ceq 'N' -and $State.next.cover -eq '')
NextPic 'https://i.scdn.co/image/abc'; SpiceNext $q
Check 'next: its picture is served by the server itself' ($State.next.cover -match '^/api/art\?next=\d+$' -and $NextArt.bytes.Length -eq 8 -and $NextArt.type -eq 'image/png')
SpiceNext ([pscustomobject]@{ title = 'X'; artist = ''; cover = 'https://i.scdn.co/image/other' })
Check 'next: the picture of another track is not shown' ($State.next.title -eq 'X' -and $State.next.cover -eq '')
$was = $NextArt.url; NextPic 'http://evil.example/p.png'; NextPic 'https://i.scdn.co/image/huge' ('A' * 1500000); NextPic 'https://i.scdn.co/image/bad' '!!!'
Check 'next: a foreign, huge or broken picture is not taken' ($NextArt.url -eq $was)
# the track that was next begins: its picture is there at once, and the same one sent again for it is not loaded twice
function Begin($title, $uri) { $script:Spice = @{ seen = [DateTime]::UtcNow }; On-Spice (@{ type = 'state'; hasTrack = $true; playing = $true; title = $title; artist = 'N'; uri = $uri } | ConvertTo-Json -Compress); $script:Spice = $null }
SpiceNext $q; $art = $State.art; Begin 'After' 'spotify:track:after'
Check 'next: once it begins, its cover is there with the title' ($ArtBytes.Length -eq 8 -and $ArtType -eq 'image/png' -and $State.art -eq $art + 1)
Set-SpiceCover ([Convert]::FromBase64String('iVBORw0KGgo=')) 'image/png'
Check 'next: the same picture again is no news' ($State.art -eq $art + 1)
Set-SpiceCover ([byte[]]@(1, 2, 3)) 'image/png'
Check 'next: another one is' ($State.art -eq $art + 2 -and $ArtBytes.Length -eq 3)
SpiceNext $q; Begin 'Someone else' 'spotify:track:jump'
Check 'next: a jump to another track does not borrow it' ($null -eq $ArtBytes)
SpiceNext $null
Check 'next: an old extension or an empty queue leaves nothing' ($null -eq $State.next)
SpiceNext $q; SpiceNext $q $true
Check 'next: nothing during an ad' ($null -eq $State.next)
SpiceNext $q; $global:Track.title = 'Song W'; Update-State
Check 'next: gone when Windows is read instead' ($null -eq $State.next)
Spice $false $true
Check 'spicetify: buffering without an ad before hides nothing' $State.hasTrack
Spice $true $false; Spice $false $true; $TailAt = [DateTime]::UtcNow.AddSeconds(-3); Spice $false $true
Check 'spicetify: no longer than 2 s' $State.hasTrack
# a cover the server downloads itself must not hold up the loop: the answer is picked up when it is there
Add-Type -AssemblyName System.Net.Http
function Answer($code) {
  $r = New-Object System.Net.Http.HttpResponseMessage($code)
  $r.Content = New-Object System.Net.Http.ByteArrayContent(, [byte[]]@(7, 8, 9))
  $r.Content.Headers.ContentType = New-Object System.Net.Http.Headers.MediaTypeHeaderValue('image/png')
  return , $r
}
$pending = New-Object 'System.Threading.Tasks.TaskCompletionSource[System.Net.Http.HttpResponseMessage]'
$ArtKey = 'spotify:track:c'; $ArtBytes = $null; $art = $State.art
$CoverJob = @{ key = 'spotify:track:c'; task = $pending.Task }
Complete-Cover
Check 'a cover still downloading is waited for' ($CoverJob -and -not $ArtBytes)
$pending.SetResult((Answer 200)); Complete-Cover
Check 'and taken when it is there' ($ArtBytes.Length -eq 3 -and $ArtType -eq 'image/png' -and $State.art -eq $art + 1 -and -not $CoverJob)
$ArtBytes = $null; $CoverJob = @{ key = 'spotify:track:old'; task = [System.Threading.Tasks.Task]::FromResult((Answer 200)) }; Complete-Cover
Check 'the cover of a track already gone is dropped' (-not $ArtBytes -and -not $CoverJob)
# a download that failed is tried again, the same way Windows covers are: six quick tries, then every 5 s for a minute
function Failed($code, $tries) { $script:CoverJob = @{ key = 'spotify:track:c'; url = 'https://10.255.255.1/x'; since = [DateTime]::UtcNow; tries = $tries; task = [System.Threading.Tasks.Task]::FromResult((Answer $code)) }; Complete-Cover }
$n = $Log.Count; Failed 404 1
Check 'an error answer is no cover, and another try is set' (-not $ArtBytes -and $CoverJob -and -not $CoverJob.task -and $Log.Count -eq $n + 1 -and $Log[$Log.Count - 1].lvl -eq 'warn')
Check 'the second try comes soon' (($CoverJob.at - [DateTime]::UtcNow).TotalSeconds -le 1)
Complete-Cover
Check 'but not before its time' (-not $CoverJob.task)
$CoverJob.at = [DateTime]::UtcNow; Complete-Cover
Check 'and then it starts' ($CoverJob.task -and $CoverJob.tries -eq 2)
$n = $Log.Count; Failed 404 7
Check 'after six tries the next is 5 s away, without another line in the journal' (($CoverJob.at - [DateTime]::UtcNow).TotalSeconds -gt 4 -and $Log.Count -eq $n)
$CoverJob.since = [DateTime]::UtcNow.AddSeconds(-61); $CoverJob.task = [System.Threading.Tasks.Task]::FromResult((Answer 404)); Complete-Cover
Check 'after a minute it stops trying' (-not $CoverJob)
$late = New-Object 'System.Threading.Tasks.TaskCompletionSource[System.Net.Http.HttpResponseMessage]'; $late.SetCanceled()
$n = $Log.Count; $CoverJob = @{ key = 'spotify:track:c'; url = 'https://10.255.255.1/x'; since = [DateTime]::UtcNow; tries = 1; task = $late.Task }; Complete-Cover
Check 'a timeout is tried again too' (-not $ArtBytes -and $CoverJob -and $Log.Count -eq $n + 1 -and $Log[$Log.Count - 1].lvl -eq 'warn')
$CoverJob = @{ key = 'spotify:track:c'; url = 'https://10.255.255.1/x'; since = [DateTime]::UtcNow; tries = 3; task = $null; at = [DateTime]::UtcNow }; $ArtKey = 'spotify:track:d'; Complete-Cover
Check 'no more tries once the track has changed' (-not $CoverJob)
# nobody answers on this address: the start must come back at once, the failure later
$ArtKey = 'spotify:track:c'; $sw = [System.Diagnostics.Stopwatch]::StartNew(); Start-Cover 'spotify:track:c' 'https://10.255.255.1/x'
Check 'starting a download does not wait for it' ($sw.ElapsedMilliseconds -lt 1000 -and $CoverJob.task)
for ($i = 0; $i -lt 80 -and $CoverJob.task; $i++) { Start-Sleep -Milliseconds 100; Complete-Cover }
Check 'and the attempt gives up by itself' (-not $CoverJob.task -and -not $ArtBytes)
# now-playing.txt and /api/song carry the same clean title as the toast
function Song($title, $artist) { $State.hasTrack = $true; $State.title = $title; $State.artist = $artist; $State.links = $null; (Get-Song) -replace ([string][char]0x2014), '-' }
Check 'song: "- Remastered 2011" is cut' ((Song 'Time - Remastered 2011' 'A') -ceq 'A - Time')
Check 'song: "(2009 Remaster)" is cut' ((Song 'Time (2009 Remaster)' 'A') -ceq 'A - Time')
Check 'song: a featured artist moves to the artist' ((Song 'Time (feat. B & C)' 'A') -ceq 'A, B, C - Time')
Check 'song: and is not repeated' ((Song 'Time (with B)' 'A, B') -ceq 'A, B - Time')
Check 'song: "with" as a word stays' ((Song 'Dancing (With Myself)' 'A') -ceq 'A - Dancing (With Myself)')
Check 'song: a title that is nothing but the note stays' ((Song '(Remastered)' 'A') -ceq 'A - (Remastered)')
Note-Settings '{"cleanTitle":false}'
Check 'song: left alone with the setting off' ((Song 'Time - Remastered 2011' 'A') -ceq 'A - Time - Remastered 2011')
Note-Settings '{"margin":1}'
Check 'song: cleaned when the setting is not saved yet' ((Song 'Time - Remastered' 'A') -ceq 'A - Time')
$State.hasTrack = $false
# a font that has to be downloaded is answered later, not waited for
$FontFails = @{}; $FontCache = Join-Path ([System.IO.Path]::GetTempPath()) "tt-unit-fonts-$PID"
function Font($code, $type, $css) {
  $r = Answer $code; $r.Content.Headers.ContentType = New-Object System.Net.Http.Headers.MediaTypeHeaderValue($type)
  $client = [pscustomobject]@{ closed = $false }; $client | Add-Member ScriptMethod Close { $this.closed = $true }
  $job = @{ client = $client; stream = (New-Object System.IO.MemoryStream); url = "https://fonts.example/$code/$type"; file = (Join-Path $FontCache "f$code"); css = $css; task = [System.Threading.Tasks.Task]::FromResult($r) }
  $script:FontJobs.Add($job); Complete-Fonts; return $job
}
$FontJobs = New-Object System.Collections.Generic.List[object]
$j = Font 200 'font/woff2' $false; $out = [System.Text.Encoding]::ASCII.GetString($j.stream.ToArray())
Check 'fonts: a downloaded font is sent, saved and the connection closed' ($out -match '^HTTP/1.1 200' -and $out -match 'font/woff2' -and (Test-Path $j.file) -and $j.client.closed -and -not $FontJobs.Count)
$j = Font 201 'text/html' $false; $out = [System.Text.Encoding]::ASCII.GetString($j.stream.ToArray())
Check 'fonts: a stub page is refused, not saved, not asked for again' ($out -match '^HTTP/1.1 502' -and -not (Test-Path $j.file) -and $FontFails[$j.url] -and $j.client.closed)
$j = Font 404 'font/woff2' $false; $out = [System.Text.Encoding]::ASCII.GetString($j.stream.ToArray())
Check 'fonts: an error answer is a 502' ($out -match '^HTTP/1.1 502' -and -not (Test-Path $j.file) -and $j.client.closed)
Remove-Item -Recurse -Force $FontCache -ErrorAction SilentlyContinue
# ---- Spicetify: who may connect, and what the frame reader does with odd input
Check 'the C# helper is found in server.ps1' ($wsDef -like '*Same(byte*')
$cx = [byte[]](1..200); $cy = [byte[]]$cx.Clone(); $cz = [byte[]]$cx.Clone(); $cz[199] = 0
Check 'cover compare: the same bytes are the same' ([WsMask]::Same($cx, $cy))
Check 'cover compare: one byte apart at the same length differs' (-not [WsMask]::Same($cx, $cz))
Check 'cover compare: another length differs' (-not [WsMask]::Same($cx, [byte[]]$cx[0..198]))
Check 'cover compare: no earlier picture differs' (-not [WsMask]::Same($cx, $null))
Check 'cover compare: no new picture differs' (-not [WsMask]::Same($null, $cx))
Check 'cover compare: two empty pictures are the same' ([WsMask]::Same([byte[]]@(), [byte[]]@()))
Check 'spicetify origin: the Spotify app is let in' ((Test-SpiceOrigin 'https://xpui.app.spotify.com') -and (Test-SpiceOrigin 'sp://xpui'))
Check 'spicetify origin: a foreign page, a lookalike and no origin are not' (-not ((Test-SpiceOrigin 'https://evil.example') -or (Test-SpiceOrigin 'https://xpui.app.spotify.com.evil.example') -or (Test-SpiceOrigin 'http://xpui.app.spotify.com') -or (Test-SpiceOrigin '') -or (Test-SpiceOrigin 'sp://xpui/x')))
function Frame([string]$text, [int]$op = 1, [bool]$fin = $true, [bool]$mask = $true, [byte[]]$raw = $null) {
  $p = if ($raw) { $raw } else { [Text.Encoding]::UTF8.GetBytes($text) }
  $first = if ($fin) { 0x80 -bor $op } else { $op }; $m = [byte[]](1, 2, 3, 4); $mb = if ($mask) { 0x80 } else { 0 }
  $h = if ($p.Length -lt 126) { [byte[]]@($first, ($mb -bor $p.Length)) } else { [byte[]]@($first, ($mb -bor 126), ($p.Length -shr 8), ($p.Length -band 255)) }
  $d = [byte[]]$p.Clone(); if ($mask) { for ($i = 0; $i -lt $d.Length; $i++) { $d[$i] = $d[$i] -bxor $m[$i % 4] }; $h = $h + $m }
  return [byte[]]($h + $d)
}
function WsOpen {
  $global:WsIn = [byte[]]@(); $global:WsPos = 0; $global:WsOut = 0
  $c = [pscustomobject]@{ closed = $false }
  $c | Add-Member NoteProperty Client ([pscustomobject]@{})
  $c.Client | Add-Member ScriptMethod Poll { param($a, $b) $false }
  $c | Add-Member ScriptProperty Available { $global:WsIn.Length - $global:WsPos }
  $c | Add-Member ScriptMethod Close { $this.closed = $true }
  $st = [pscustomobject]@{}
  $st | Add-Member ScriptMethod Read { param($b, $o, $n) $k = [Math]::Min($n, $global:WsIn.Length - $global:WsPos); [Array]::Copy($global:WsIn, $global:WsPos, $b, $o, $k); $global:WsPos += $k; $k }
  $st | Add-Member ScriptMethod Write { param($b, $o, $n) $global:WsOut += $n }
  $script:Spice = @{ client = $c; stream = $st; buf = (New-Object System.IO.MemoryStream); msg = $null; seen = [DateTime]::UtcNow }
  $script:SpiceState = $null; $script:ArtKey = ''
}
function WsFeed([byte[]]$b) { $global:WsIn = [byte[]]($global:WsIn + $b); Read-Spice }
$st = '{"type":"state","uri":"spotify:track:A","title":"T"}'
WsOpen; WsFeed (Frame $st)
Check 'spicetify frames: a masked text message is read' ($script:SpiceState.uri -eq 'spotify:track:A')
WsOpen; $big = '{"type":"state","uri":"spotify:track:B","pad":"' + ('x' * 300) + '"}'; WsFeed (Frame $big)
Check 'spicetify frames: a message over 125 bytes (long length field)' ($script:SpiceState.uri -eq 'spotify:track:B')
WsOpen; WsFeed (Frame '{"type":"state","uri":' 1 $false); WsFeed (Frame '"spotify:track:C"}' 0 $true)
Check 'spicetify frames: a message in two fragments' ($script:SpiceState.uri -eq 'spotify:track:C')
WsOpen; $two = [byte[]]((Frame '{"type":"state","uri":"spotify:track:D"}') + (Frame '{"type":"state","uri":"spotify:track:E"}')); WsFeed $two
Check 'spicetify frames: two messages in one read, both taken' ($script:SpiceState.uri -eq 'spotify:track:E')
WsOpen; $f = Frame $st; WsFeed ([byte[]]$f[0..9])
Check 'spicetify frames: half a message waits' ($null -eq $script:SpiceState -and $script:Spice)
WsFeed ([byte[]]$f[10..($f.Length - 1)])
Check 'spicetify frames: and is taken when the rest comes' ($script:SpiceState.uri -eq 'spotify:track:A')
WsOpen; WsFeed (Frame 'not json at all'); Check 'spicetify frames: text that is not JSON keeps the connection' ($null -ne $script:Spice)
WsOpen; WsFeed (Frame '' 9 $true $true ([byte[]](1, 2))); Check 'spicetify frames: a ping is answered' ($global:WsOut -gt 0 -and $null -ne $script:Spice)
WsOpen; $huge = [byte[]](0x81, 127, 0, 0, 0, 0, 0xFF, 0xFF, 0xFF, 0xFF); WsFeed $huge
Check 'spicetify frames: a length of 4 GB closes the connection, nothing is waited for' ($null -eq $script:Spice)
WsOpen; WsFeed ([byte[]](0x81, 127, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF))
Check 'spicetify frames: a negative length closes it too' ($null -eq $script:Spice)
WsOpen; WsFeed (Frame '' 8 $true $true ([byte[]](3, 232))); Check 'spicetify frames: a close frame closes' ($null -eq $script:Spice)
WsOpen; $script:Spice.seen = [DateTime]::UtcNow.AddSeconds(-11); Read-Spice; Check 'spicetify frames: ten silent seconds close it' ($null -eq $script:Spice)
$Spice = $null; Read-Spice; Check 'spicetify frames: no connection is no work' $true
# what a command to Spicetify can honestly say: not sent, sent (no word from Spotify), or Windows's own answer
WsOpen; $script:SpiceState = @{ uri = 'x' }
Check 'control: a written frame is reported as sent' ((Send-Ws ([byte[]](1, 2, 3))) -eq $true)
Check 'control: no connection is reported as not sent' ($(Close-Spice 'test'; Send-Ws ([byte[]](1, 2, 3))) -eq $false)
WsOpen; $script:SpiceState = @{ uri = 'x' }; $script:Spice.stream | Add-Member -Force ScriptMethod Write { param($b, $o, $n) throw 'broken pipe' }
Check 'control: a write that fails is reported as not sent, and the connection is dropped' ((Send-Ws ([byte[]](1, 2, 3))) -eq $false -and $null -eq $script:Spice)
WsOpen; $script:SpiceState = @{ uri = 'x' }; $global:WsOut = 0
$r = Invoke-Control 'toggle'
Check 'control: a command sent through Spicetify is answered as sent, with its way named' ($r.ok -eq $true -and $r.how -eq 'spicetify' -and $r.confirmed -eq $false -and $global:WsOut -gt 0)
WsOpen; $script:SpiceState = @{ uri = 'x' }; $script:Spice.stream | Add-Member -Force ScriptMethod Write { param($b, $o, $n) throw 'broken pipe' }
$r = Invoke-Control 'like'
Check 'control: a like whose write failed is not reported as done' ($r.ok -eq $false)
$Spice = $null; $SpiceState = $null
# Windows that does not answer in time is neither a refusal nor a success
$r = Invoke-Control 'toggle'
Check 'control: done by Windows is reported as confirmed' ($r.ok -eq $true -and $r.how -eq 'windows' -and $r.confirmed -eq $true -and -not $r.unknown)
$global:Refuse = $true; $r = Invoke-Control 'toggle'; $global:Refuse = $false
Check 'control: a refusal by Windows is a refusal' ($r.ok -eq $false -and -not $r.unknown)
$global:Hang = $true; $r = Invoke-Control 'toggle'; $global:Hang = $false
Check 'control: no answer in time is unknown, not refused' ($r.ok -eq $false -and $r.unknown -eq $true -and $r.how -eq 'windows' -and $r.confirmed -eq $false)
# a title is one line, whichever source it comes from
$nl = "Song`r`nX$([char]0x2028)Y"
$global:Track = @{ title = $nl; artist = "A`nB"; album = 'Alb'; next = $true; pos = 0; upd = [DateTimeOffset]::Now }; $InAd = $false; Update-State
Check 'line breaks in a title from Windows become spaces' ($State.title -ceq 'Song X Y' -and $State.artist -ceq 'A B' -and (Get-Song) -notmatch '[\r\n]')
$SpiceState = [pscustomobject]@{ ad = $false; hasTrack = $true; playing = $true; title = $nl; artist = "A`nB"; durationMs = 180000; positionMs = 500; uri = 'spotify:track:nl'; next = $null }; $SpiceAt = [DateTime]::UtcNow; Update-FromSpice
Check 'and from Spicetify' ($State.title -ceq 'Song X Y' -and $State.artist -ceq 'A B')
"FAILS=$fails"
$Log | ForEach-Object { "  log: " + $_.msg }
exit ([int]($fails -gt 0))
