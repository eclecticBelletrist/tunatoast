# server.ps1 - the TunaToast server: reads "now playing" from Windows media controls (SMTC), only from
# Spotify, and serves it to toast.html at http://127.0.0.1:8787/
#
# TunaToast is free software under the GNU GPL, version 3 or later (see LICENSE).
# The reading part is ported from the OBS plugin lingeriegoat/OBSSpotifyPlugin (GPL-2.0-or-later, Copyright (C) 2026 lingeriegoat)
# (GetCurrentTrackNative): pick the session whose app id contains a source name,
# read title/artist/album, timeline, playback status and the cover thumbnail.
#
# Needs Windows PowerShell 5.1 (powershell.exe, built into Windows 10/11), not pwsh 7.
# The OBS script tunatoast.lua starts it hidden and it quits with OBS; start.cmd runs it in a window.
# Settings, caches and now-playing.txt live in %APPDATA%\obs-studio\tunatoast.
#
# With Spicetify and its extension tunatoast-spicetify.js, Spotify itself connects here over a WebSocket
# (/spicetify) and becomes the source: exact position, ads known for sure, the full-size cover, links
# to the track and album, and play/next/previous/like from OBS hotkeys. Without it, Windows SMTC as before.

param(
    [int]$Port = 8787,
    [string]$DataDir = '',              # settings, caches, now-playing.txt; default: next to OBS's own settings
    [int]$ParentPid = 0                 # started by the OBS script: quit when OBS quits
)

$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$Version = '1.0.0'
# what the user changes lives with OBS's settings, so replacing the program folder keeps it
if (-not $DataDir) { $DataDir = if ($env:APPDATA) { Join-Path $env:APPDATA 'obs-studio\tunatoast' } else { $Root } }
$null = New-Item -ItemType Directory -Force -Path $DataDir
# the window is hidden when OBS starts the server: leave the reason of a crash on disk. The script window of OBS
# shows the first line of the last entry, so the reason goes there and the place in the code below it.
function Save-Failure($reason, $where) { try { Add-Content -LiteralPath (Join-Path $DataDir 'server-error.log') -Value "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $reason`r`n$where" -Encoding UTF8 } catch { } }
trap { Save-Failure "$_" $_.InvocationInfo.PositionMessage; break }
# an application control policy (Smart App Control, a work computer) leaves PowerShell without what the server needs
if ($ExecutionContext.SessionState.LanguageMode -ne 'FullLanguage') {
    throw 'Windows запустил PowerShell в ограниченном режиме. Проверьте Smart App Control («Безопасность Windows», «Управление приложениями и браузером») или спросите администратора компьютера.'
}
$SettingsFile = Join-Path $DataDir 'settings.json'
$PresetsFile = Join-Path $DataDir 'presets.json'   # the user's own saved templates
$NowFile = Join-Path $DataDir 'now-playing.txt'
$SavedFile = Join-Path $DataDir 'saved.txt'
$RelayFile = Join-Path $DataDir 'script.json'   # OBS 28 to 29.0: what the hotkeys script cannot tell the page itself
$Utf8 = New-Object System.Text.UTF8Encoding($false)

# ---------------------------------------------------------------- WinRT plumbing
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]

$AsTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1

function Start-Read($op, [type]$type) { $AsTask.MakeGenericMethod($type).Invoke($null, @($op)) }
function Await($op, [type]$type, [int]$ms = 3000) {
    $task = Start-Read $op $type
    if (-not $task.Wait($ms)) { throw 'WinRT call timed out' }   # a hung media broker must not freeze the server
    $task.Result
}
$PropsTask = $null; $PropsAt = [DateTime]::MinValue   # the track being read, see Update-State

$Manager = $null   # asked for on the first read, and again when reads keep failing (after sleep)

# ---------------------------------------------------------------- state
$State = [ordered]@{
    hasTrack = $false; playing = $false
    title = ''; artist = ''; album = ''
    durationMs = 0; positionMs = 0
    art = 0            # bumps when the cover changes; toast.html refetches /api/art
    settingsRev = 1    # bumps when settings.json is saved
    gen = [DateTimeOffset]::Now.ToUnixTimeMilliseconds()   # this server process: the command counter starts again with a new one
    source = 'windows' # or 'spicetify'
    links = $null      # Spicetify only: {track, album, artist} on open.spotify.com
    liked = $false
    next = $null       # Spicetify only: {title, artist, cover} of the track after this one, for the dock; never on air
    player = ''        # the Windows media session read, for the status line
    version = $Version
    cmd = $null        # {n, cmd}: a command for the toast from the dock or another tool
    cmds = @()         # the last few of them: two can arrive between polls
    ad = $null         # {title, artist} while an ad plays: the toast shows it only with «Скрывать рекламу» off
}
$ArtBytes = $null
$ArtType = 'image/jpeg'
$ArtKey = ''           # track the current cover belongs to
$ArtTries = 0
$ArtSince = [DateTime]::MinValue; $ArtLast = [DateTime]::MinValue
$NewLen = $null; $NewLenAt = [DateTime]::MinValue
$LastKey = ''; $LastPlaying = $null; $LastApp = $null; $InAd = $false; $StaleLogged = ''
$TailAt = $null        # since when the ad's sign has outlived the ad itself

# ---------------------------------------------------------------- journal: the last 15 minutes, in memory
# The settings page shows it (Журнал); the toast in OBS posts its own lines here too.
$Log = New-Object System.Collections.Generic.List[object]
$Problems = [ordered]@{}   # warnings and errors since the start, one entry per kind with a counter
$Ads = @{ count = 0; last = @() }
$ToastState = $null
$ToastSeen = [DateTime]::MinValue
$CardState = $null     # what the card source says about its card
$CardSeen = [DateTime]::MinValue
$ToastPages = @{}      # toast pages in OBS by their id, with the last report: more than one and $ToastState is only one of them
function Get-ToastCount {
    $old = [DateTime]::UtcNow.AddSeconds(-6)
    foreach ($k in @($ToastPages.Keys)) { if ($ToastPages[$k] -lt $old) { $ToastPages.Remove($k) } }
    return $ToastPages.Count
}
$Pollers = @{}   # user agent -> when it last asked for /api/now
function Log([string]$msg, [string]$lvl = 'info', [string]$src = 'сервер', [long]$t = 0) {
    $now = [DateTimeOffset]::Now.ToUnixTimeMilliseconds()
    if (-not $t -or $t -gt $now) { $t = $now }
    $Log.Add([ordered]@{ t = $t; src = $src; lvl = $lvl; msg = $msg })
    if ($lvl -ne 'info') {
        $kind = "$src $($msg -replace '\d+', '#')"   # the same trouble with another size or port
        if ($Problems.Contains($kind)) { $p = $Problems[$kind]; $p.count++; $p.t = $t; $p.msg = $msg }
        elseif ($Problems.Count -lt 50) { $Problems[$kind] = [ordered]@{ t = $t; first = $t; src = $src; lvl = $lvl; msg = $msg; count = 1 } }
    }
    while ($Log.Count -gt 0 -and ($Log[0].t -lt $now - 15 * 60 * 1000 -or $Log.Count -gt 5000)) { $Log.RemoveAt(0) }
    if ($src -eq 'сервер') { Write-Host ('[{0}] {1}' -f (Get-Date -Format 'HH:mm:ss'), $msg) }
}
$KeyAt = [DateTimeOffset]::MinValue   # when the track last changed
# presses of the hotkeys already carried out, by «command id» -> result: a hotkey reaches every toast page, and on OBS 28 two pages read the same batch
# from the file. Kept long enough for a redelivery (about a minute), and at most 64; a click with no id is never kept and so never pushes one out
$Presses = [ordered]@{}
$HeldKey = ''; $HeldAt = [DateTime]::MinValue   # an item with no album, waiting to be believed

function Find-Session {
    if (-not $script:Manager) {
        $script:Manager = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
    }
    $sessions = $script:Manager.GetSessions()
    foreach ($s in $sessions) {
        # the two names Spotify registers under (the installer and the Store); -in ignores case
        if ($s.SourceAppUserModelId -in 'Spotify.exe', 'SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify') { return $s }
    }
    return $null
}

# a title is one line: in the journal, in now-playing.txt and in the answer to a bot
function Get-Line($text) { return ([string]$text) -replace '[\x00-\x1F\x85\u2028\u2029]+', ' ' }

function Read-Cover($props) {
    if (-not $props.Thumbnail) { return $false }
    # a short wait: the cover is tried again anyway
    $stream = Await ($props.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType]) 500
    if (-not $stream -or $stream.Size -eq 0) { return $false }
    # some builds hand PowerShell a bare __ComObject that matches no overload by name; invoking by signature casts it
    $net = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [type[]]@([Windows.Storage.Streams.IInputStream])).Invoke($null, @($stream))
    $mem = New-Object System.IO.MemoryStream
    if (-not $net.CopyToAsync($mem).Wait(500)) { throw 'Windows не отдала картинку вовремя' }
    $net.Dispose()
    $bytes = $mem.ToArray()
    if ($stream.ContentType) { $script:ArtType = $stream.ContentType }
    # read twice per track: the toast refetches only when the picture is another one
    if (-not [WsMask]::Same($bytes, $script:ArtBytes)) { $script:State.art++ }
    $script:ArtBytes = $bytes
    return $true
}

# the same clean-up as tidy() in toast.html: "Song - Remastered 2011", "Song (2009 Remaster)", "Song (feat. X)"
function Get-Tidy([string]$title, [string]$artist) {
    $remaster = [regex]'(?i)\s+[-–—]\s+(\d{4}\s+)?(digital(ly)?\s+)?remaster(ed)?(\s+(version|\d{4}))*\s*$|\s*[([](\d{4}\s+)?(digital(ly)?\s+)?remaster(ed)?[^)\]]*[)\]]'
    $feat = [regex]'(?i)\s*[([]\s*(feat\.?|ft\.?|featuring|with)\s+([^)\]]+)[)\]]'
    $clean = $remaster.Replace($title, '', 1)
    $f = $feat.Match($clean)
    if ($f.Success) {
        $split = '\s*(?:,|&| and | и )\s*'
        $have = @($artist -csplit $split)
        $names = @($f.Groups[2].Value -csplit $split | Where-Object { $_ -and $_ -notin $have })
        # «with» is also an ordinary word («Dancing (With Myself)»): cut it only when it repeats the artist line
        if ($f.Groups[1].Value -ne 'with' -or -not $names.Count) {
            $clean = $feat.Replace($clean, '', 1)
            if ($names.Count) { $artist = (@($artist) + $names | Where-Object { $_ }) -join ', ' }
        }
    }
    $clean = $clean.Trim()
    return @($(if ($clean) { $clean } else { $title }), $artist)
}
$CleanTitle = $true
function Note-Settings([string]$json) {
    try { $script:CleanTitle = ($json | ConvertFrom-Json).cleanTitle -ne $false } catch { }
}

# one line for chat bots (!song) and text sources: artist — title, and the link when Spicetify gives one
function Get-Song {
    if (-not $State.hasTrack) { return '' }
    $title, $artist = if ($CleanTitle) { Get-Tidy $State.title $State.artist } else { $State.title, $State.artist }
    $line = "$artist — $title"
    if ($State.links -and $State.links.track) { $line += " $($State.links.track)" }
    return $line
}

# now-playing.txt for text sources and bots: empty when nothing plays; a failed write is tried again
$NowText = $null
function Write-Now([string]$text) {
    if ($text -ceq $script:NowText) { return }
    try { [System.IO.File]::WriteAllText($NowFile, $text, $Utf8); $script:NowText = $text } catch { }
}

# the journal lines for a new track and for play/pause, whichever source reads them
function Note-Changes([string]$key) {
    if ($key -ne $script:LastKey) {
        $d = [TimeSpan]::FromMilliseconds($State.durationMs); $len = '{0}:{1:00}' -f [int][Math]::Floor($d.TotalMinutes), $d.Seconds
        Log "трек: $($State.title) — $($State.artist) ($len)$(if ($State.album) { ", альбом «$($State.album)»" })"
        $script:LastKey = $key
    }
    if ($State.playing -ne $script:LastPlaying) {
        Log $(if ($State.playing) { 'играет' } else { 'пауза' })
        $script:LastPlaying = $State.playing
    }
}

function Note-Ad([bool]$ad, [string]$title, [string]$artist) {
    $State.ad = if ($ad) { [ordered]@{ title = $title; artist = $artist } } else { $null }
    if ($ad -and -not $script:InAd) {
        $script:Ads.count++
        $script:Ads.last = @(@($script:Ads.last) + "$artist — $title" | Select-Object -Last 10)
    }
    if ($ad -and -not $script:InAd) { Log "реклама: «$title»" }
    if (-not $ad -and $script:InAd) { Log 'реклама закончилась' }
    $script:InAd = $ad
}

# Between two ads the next track shows through for half a second, still carrying a sign of the ad. After an ad, an
# item with that sign stays the ad; for 2 s at most, so that a sign that got stuck cannot hide the music.
function Test-AdTail([bool]$ad, [bool]$sign) {
    if ($ad -or -not $script:InAd -or -not $sign) { $script:TailAt = $null; return $false }
    if (-not $script:TailAt) { $script:TailAt = [DateTime]::UtcNow }
    return ([DateTime]::UtcNow - $script:TailAt).TotalSeconds -lt 2
}

function Update-State {
    $State.next = $null
    $session = Find-Session
    $app = if ($session) { $session.SourceAppUserModelId } else { '' }
    $State.player = $app
    if ($app -ne $script:LastApp) {
        if ($app) { Log "Spotify найден: $app" } else { Log 'Spotify не найден среди медиасессий Windows' 'warn' }
        $script:LastApp = $app
    }
    if (-not $session) { $script:PropsTask = $null; $State.hasTrack = $false; $State.ad = $null; return }

    # A hung Spotify leaves this unanswered for seconds, and waiting here would starve the page's polls: look
    # briefly, and pick the answer up on a later pass. The last track stays meanwhile.
    if (-not $script:PropsTask) {
        $script:PropsTask = Start-Read ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
        $script:PropsAt = [DateTime]::UtcNow
    }
    # Wait throws on a failed read: forget it, or every later pass gets the same failure back
    try { $done = $script:PropsTask.Wait(100) } catch { $script:PropsTask = $null; throw }
    if (-not $done) {
        if (([DateTime]::UtcNow - $script:PropsAt).TotalSeconds -lt 3) { return }
        $script:PropsTask = $null; throw 'WinRT call timed out'
    }
    $task = $script:PropsTask; $script:PropsTask = $null
    $props = $task.Result
    if (-not $props) { $State.hasTrack = $false; $State.ad = $null; return }
    $title = Get-Line $props.Title; $artist = Get-Line $props.Artist
    $timeline = $session.GetTimelineProperties()
    $playback = $session.GetPlaybackInfo()

    # Spotify Free ads come as a track with no album and next/previous disabled; they may name an artist
    $c = $playback.Controls
    $off = -not $c.IsNextEnabled -and -not $c.IsPreviousEnabled
    $ad = -not $props.AlbumTitle -and $off
    if (Test-AdTail $ad $off) { $State.hasTrack = $false; return }
    Note-Ad $ad $title $artist
    $verdict = if ($ad) { 'ad' } else { '' }
    # An ad shows up with its buttons still on and loses them up to 10 s later, so no album waits before it is a track.
    if ($props.AlbumTitle) { $script:HeldKey = '' }
    elseif (-not $ad -and $props.Title) {
        $item = "$title`0$artist"
        if ($item -ne $script:HeldKey) { $script:HeldKey = $item; $script:HeldAt = [DateTime]::UtcNow }
        $verdict = if (([DateTime]::UtcNow - $script:HeldAt).TotalSeconds -lt 12) { 'held' } else { 'shown' }
    }
    # Spotify with nothing loaded has no title
    if (-not $props.Title -or $verdict -eq 'ad' -or $verdict -eq 'held') { $State.hasTrack = $false; return }

    # Windows swaps the timeline before the title: for a moment the old track has the next one's length
    $ms = [long]($timeline.EndTime - $timeline.StartTime).TotalMilliseconds
    if ($State.hasTrack -and $ms -ne $State.durationMs -and $State.title -ceq $title -and $State.artist -ceq $artist) {
        if ($ms -ne $script:NewLen) { $script:NewLen = $ms; $script:NewLenAt = [DateTime]::UtcNow }
        if (([DateTime]::UtcNow - $script:NewLenAt).TotalSeconds -lt 1) { return }
    }
    $script:NewLen = $null
    $State.hasTrack = $true
    $State.playing = ($playback.PlaybackStatus -eq 'Playing')
    $State.title = $title
    $State.artist = $artist
    $State.album = Get-Line $props.AlbumTitle
    $State.durationMs = $ms

    # SMTC updates Position only now and then; extrapolate from its timestamp while playing.
    $pos = $timeline.Position.TotalMilliseconds
    $key = $State.title + "`0" + $State.artist
    if ($key -ne $script:ArtKey -and $script:ArtKey) { $script:KeyAt = if ($script:HeldKey) { [DateTimeOffset]$script:HeldAt } else { [DateTimeOffset]::Now } }   # a skip, not the first read; a track held back for lack of an album began when it was first seen
    # right after a skip the timeline can still be the previous track's: wait for a fresh one
    if ($script:KeyAt -ne [DateTimeOffset]::MinValue -and $timeline.LastUpdatedTime -lt $script:KeyAt.AddSeconds(-1)) {
        $pos = 0
        if ($StaleLogged -ne $key) { Log 'шкала времени ещё от прошлого трека, держу позицию на нуле'; $script:StaleLogged = $key }
    }
    elseif ($State.playing) { $pos += ([DateTimeOffset]::Now - $timeline.LastUpdatedTime).TotalMilliseconds }
    $State.positionMs = [long][Math]::Max(0, [Math]::Min($pos, $State.durationMs))

    Note-Changes $key

    # The cover can arrive a moment after the title, so retry a few polls after a change.
    if ($key -ne $script:ArtKey) {
        $script:ArtKey = $key; $script:ArtTries = 0; $script:ArtSince = [DateTime]::UtcNow
        $script:ArtBytes = $null; $State.art++; $script:ArtChecked = 0
    }
    # six quick tries, then every 5 s for a minute while the same track plays
    $age = ([DateTime]::UtcNow - $script:ArtSince).TotalSeconds
    if (-not $script:ArtBytes -and ($script:ArtTries -lt 6 -or ($age -lt 60 -and ([DateTime]::UtcNow - $script:ArtLast).TotalSeconds -ge 5))) {
        $script:ArtTries++; $script:ArtLast = [DateTime]::UtcNow
        $got = $false
        try { $got = Read-Cover $props } catch { Log "обложка: ошибка чтения: $_" 'warn' }
        if ($got) { Log "обложка: $([math]::Round($script:ArtBytes.Length / 1KB)) КБ, $script:ArtType, попытка $script:ArtTries" }
        elseif ($script:ArtTries -eq 6) { Log 'обложка: Spotify пока не отдал картинку, пробую ещё минуту' 'warn' }
    }
    # right after a change Windows can still hand over the previous cover: look again after 0.4, 1 and 2 s
    elseif ($script:ArtBytes -and $script:ArtChecked -lt 3 -and $age -ge (0.4, 1, 2)[$script:ArtChecked]) {
        $script:ArtChecked++
        try { $null = Read-Cover $props } catch { Log "обложка: ошибка чтения: $_" 'warn' }
    }
}

# ---------------------------------------------------------------- Spicetify: Spotify itself, over a WebSocket
# One connection at a time, kept open across the main loop; frames are read when bytes are waiting.
Add-Type -TypeDefinition 'public static class WsMask { public static void Apply(byte[] d, byte[] m) { for (int i = 0; i < d.Length; i++) d[i] ^= m[i & 3]; } public static bool Same(byte[] a, byte[] b) { if (a == null || b == null || a.Length != b.Length) return false; for (int i = 0; i < a.Length; i++) if (a[i] != b[i]) return false; return true; } }'
$Spice = $null         # @{ client; stream; buf; msg; seen }
$SpiceState = $null    # the last state message
$SpiceAt = [DateTime]::MinValue
$SpicePicture = '^https://([a-z0-9-]+\.)*(scdn\.co|spotifycdn\.com)/'
$KeepClient = $false
$CoverHttp = $null; $CoverJob = $null    # a cover being downloaded, or waiting for its next try
$SpiceFresh = $false   # a state message has arrived since the last look
$SpiceCover = $null    # @{ key; bytes; type }: Spotify sends a cover once, Windows may be read in between
$NextArt = $null       # @{ url; bytes; type; n }: the picture of the next track
Add-Type -AssemblyName System.Net.Http

# Spotify's own page; anything else (a web page in a browser) may not drive the player
function Test-SpiceOrigin([string]$o) { return $o -match '^(https://xpui\.app\.spotify\.com|sp://xpui)$' }

function Test-SpiceLive { return $script:Spice -and $script:SpiceState -and ([DateTime]::UtcNow - $script:Spice.seen).TotalSeconds -lt 5 }

function Send-Ws([byte[]]$data, [int]$op = 1) {
    $sp = $script:Spice
    if (-not $sp -or $data.Length -ge 65536) { return $false }
    $first = 0x80 -bor $op   # (a comma binds tighter than -bor)
    $head = if ($data.Length -lt 126) { [byte[]]@($first, $data.Length) }
            else { [byte[]]@($first, 126, ($data.Length -shr 8), ($data.Length -band 255)) }
    try { $sp.stream.Write($head, 0, $head.Length); $sp.stream.Write($data, 0, $data.Length); return $true }
    catch { Close-Spice "ошибка отправки: $_"; return $false }
}

function Close-Spice([string]$why) {
    if (-not $script:Spice) { return }
    try { $script:Spice.client.Close() } catch { }
    $script:Spice = $null; $script:SpiceState = $null
    $script:ArtKey = ''                       # let Windows read its own cover again
    $State.source = 'windows'; $State.links = $null; $State.liked = $false; $State.next = $null
    Log "Spicetify отключён ($why), читаю из Windows" 'warn'
}

function Open-Spice($client, $stream, $req) {
    $origin = [string]$req.headers['origin']
    if ($req.headers['upgrade'] -ne 'websocket' -or -not (Test-SpiceOrigin $origin)) {
        Log "Spicetify: отклонено подключение, Origin «$origin»" 'warn'
        Send $stream 403 'text/plain' @(); return
    }
    $sha = [System.Security.Cryptography.SHA1]::Create()
    $accept = [Convert]::ToBase64String($sha.ComputeHash([System.Text.Encoding]::ASCII.GetBytes([string]$req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')))
    $h = [System.Text.Encoding]::ASCII.GetBytes("HTTP/1.1 101 Switching Protocols`r`nUpgrade: websocket`r`nConnection: Upgrade`r`nSec-WebSocket-Accept: $accept`r`n`r`n")
    $stream.Write($h, 0, $h.Length)
    if ($script:Spice) { Close-Spice 'новое подключение' }
    $script:Spice = @{ client = $client; stream = $stream; buf = (New-Object System.IO.MemoryStream); msg = $null; seen = [DateTime]::UtcNow }
    $script:KeepClient = $true
}

function Read-Spice {
    $sp = $script:Spice
    if (-not $sp) { return }
    $c = $sp.client
    try {
        if ($c.Client.Poll(0, [System.Net.Sockets.SelectMode]::SelectRead) -and $c.Available -eq 0) { Close-Spice 'Spotify закрыт'; return }
        while ($c.Available -gt 0) {
            $chunk = New-Object byte[] ([Math]::Min($c.Available, 65536))
            $n = $sp.stream.Read($chunk, 0, $chunk.Length)
            if ($n -le 0) { Close-Spice 'Spotify закрыт'; return }
            $sp.buf.Write($chunk, 0, $n); $sp.seen = [DateTime]::UtcNow
        }
    } catch { Close-Spice "ошибка чтения: $_"; return }
    if (([DateTime]::UtcNow - $sp.seen).TotalSeconds -gt 10) { Close-Spice 'Spotify молчит 10 с'; return }

    while ($script:Spice) {
        $b = $sp.buf.ToArray(); $len = $b.Length
        if ($len -lt 2) { return }
        $fin = ($b[0] -band 0x80) -ne 0; $op = $b[0] -band 0x0F
        $masked = ($b[1] -band 0x80) -ne 0; $plen = [long]($b[1] -band 0x7F); $i = 2
        if ($plen -eq 126) { if ($len -lt 4) { return }; $plen = ([long]$b[2] -shl 8) -bor $b[3]; $i = 4 }
        elseif ($plen -eq 127) { if ($len -lt 10) { return }; $plen = 0; for ($k = 2; $k -lt 10; $k++) { $plen = ($plen -shl 8) -bor $b[$k] }; $i = 10 }
        if ($plen -lt 0 -or $plen -gt 8MB) { Close-Spice 'слишком большое сообщение'; return }
        $mask = $null
        if ($masked) { if ($len -lt $i + 4) { return }; $mask = [byte[]]$b[$i..($i + 3)]; $i += 4 }
        if ($len -lt $i + $plen) { return }
        $payload = New-Object byte[] $plen
        [Array]::Copy($b, $i, $payload, 0, $plen)
        if ($masked) { [WsMask]::Apply($payload, $mask) }
        $rest = New-Object System.IO.MemoryStream
        if ($len -gt $i + $plen) { $rest.Write($b, $i + $plen, $len - $i - $plen) }
        $sp.buf = $rest
        switch ($op) {
            0 { if ($sp.msg) { $sp.msg.Write($payload, 0, $payload.Length); if ($fin) { On-Spice ($Utf8.GetString($sp.msg.ToArray())); $sp.msg = $null } } }
            1 { if ($fin) { On-Spice ($Utf8.GetString($payload)) } else { $sp.msg = New-Object System.IO.MemoryStream; $sp.msg.Write($payload, 0, $payload.Length) } }
            8 { Close-Spice 'Spotify закрыл соединение'; return }
            9 { $null = Send-Ws $payload 10 }
        }
    }
}

function On-Spice([string]$text) {
    $script:Spice.seen = [DateTime]::UtcNow
    try { $m = $text | ConvertFrom-Json } catch { Log 'Spicetify: непонятное сообщение' 'warn'; return }
    switch ([string]$m.type) {
        'hello' { Log "Spicetify подключён: $(if ($m.spotify) { "Spotify $($m.spotify), " })расширение v$($m.ext). Читаю из Spotify, а не из Windows" }
        'state' {
            $was = $script:SpiceState.next
            $script:SpiceState = $m; $script:SpiceAt = [DateTime]::UtcNow; $script:SpiceFresh = $true
            $key = [string]$m.uri
            if ($key -and $key -ne $script:ArtKey) {
                $script:ArtKey = $key; $script:ArtBytes = $null; $State.art++
                if ($SpiceCover -and $SpiceCover.key -eq $key) { $script:ArtBytes = $SpiceCover.bytes; $script:ArtType = $SpiceCover.type }
                # the track that was next: its picture is here already, so the toast enters with it. The one Spotify sends for the track itself still follows
                elseif ($NextArt -and $was -and $was.cover -ceq $NextArt.url -and $was.title -ceq [string]$m.title -and $was.artist -ceq [string]$m.artist) { $script:ArtBytes = $NextArt.bytes; $script:ArtType = $NextArt.type }
            }
        }
        'nextcover' {
            # the picture of the next track: for the dock, and for the toast once that track begins
            $data = [string]$m.data
            if ([string]$m.url -notmatch $SpicePicture -or -not $data -or $data.Length -gt 1400000) { return }
            try {
                $type = if ([string]$m.mime -match '^image/(jpeg|png|webp|gif)$') { [string]$m.mime } else { 'image/jpeg' }
                $n = if ($script:NextArt) { $script:NextArt.n + 1 } else { 1 }
                $script:NextArt = @{ url = [string]$m.url; bytes = [Convert]::FromBase64String($data); type = $type; n = $n }
            } catch { Log "обложка следующего трека не получена: $_" 'warn' }
        }
        'cover' {
            if ([string]$m.key -ne $script:ArtKey) { return }
            try {
                if ($m.data) { Set-SpiceCover ([Convert]::FromBase64String([string]$m.data)) ([string]$m.mime) }
                else {
                    if ([string]$m.url -notmatch $SpicePicture) { throw "чужой адрес $($m.url)" }
                    Start-Cover ([string]$m.key) ([string]$m.url)
                }
            } catch { Log "обложка из Spotify не получена: $_" 'warn' }
        }
    }
}

function Set-SpiceCover([byte[]]$bytes, [string]$type, [string]$note = '') {
    if ($type -notmatch '^image/(jpeg|png|webp|gif)$') { $type = 'image/jpeg' }
    if (-not [WsMask]::Same($bytes, $script:ArtBytes)) { $State.art++ }   # the same as the one sent ahead: nothing to load again
    $script:ArtBytes = $bytes; $script:ArtType = $type; $script:CoverJob = $null
    $script:SpiceCover = @{ key = $script:ArtKey; bytes = $bytes; type = $type }
    Log "обложка из Spotify: $([math]::Round($bytes.Length / 1KB)) КБ$note"
}

# The page could not read its own picture: fetch it here, without holding up the loop. A newer request
# replaces the one in flight. A failed download is tried again as a Windows cover is: six quick tries,
# then every 5 s for a minute, while the same track plays.
function Start-Cover([string]$key, [string]$url) {
    $script:CoverJob = @{ key = $key; url = $url; since = [DateTime]::UtcNow; tries = 0; task = $null; at = [DateTime]::MinValue }
    Complete-Cover
}

function Complete-Cover {
    $job = $script:CoverJob
    if (-not $job) { return }
    if ($job.key -ne $script:ArtKey) { $script:CoverJob = $null; return }
    if (-not $job.task) {
        if ([DateTime]::UtcNow -lt $job.at) { return }
        if (-not $script:CoverHttp) {
            $script:CoverHttp = New-Object System.Net.Http.HttpClient
            $script:CoverHttp.Timeout = [TimeSpan]::FromSeconds(4)
            $script:CoverHttp.MaxResponseContentBufferSize = 5MB
        }
        $job.tries++
        $job.task = $script:CoverHttp.GetAsync($job.url)
        return
    }
    if (-not $job.task.IsCompleted) { return }
    try {
        if ($job.task.IsCanceled) { throw 'время вышло' }
        $resp = $job.task.GetAwaiter().GetResult()
        $null = $resp.EnsureSuccessStatusCode()
        Set-SpiceCover ($resp.Content.ReadAsByteArrayAsync().Result) ([string]$resp.Content.Headers.ContentType.MediaType) ', скачана сервером'
    } catch {
        if ($job.tries -le 1) { Log "обложка из Spotify не получена, пробую ещё: $_" 'warn' }
        if (([DateTime]::UtcNow - $job.since).TotalSeconds -ge 60) {
            Log "обложка из Spotify так и не скачалась: $_" 'warn'
            $script:CoverJob = $null; return
        }
        $job.task = $null
        $job.at = [DateTime]::UtcNow.AddSeconds($(if ($job.tries -lt 6) { 0.5 } else { 5 }))
    }
}

function Update-FromSpice {
    $s = $script:SpiceState
    $State.source = 'spicetify'
    $State.next = $null
    if (Test-AdTail ([bool]$s.ad) ([bool]$s.buffering)) { $State.hasTrack = $false; return }
    Note-Ad ([bool]$s.ad) (Get-Line $s.title) (Get-Line $s.artist)
    if ($s.ad -or -not $s.hasTrack -or -not $s.title) { $State.hasTrack = $false; return }
    $State.hasTrack = $true
    $State.playing = [bool]$s.playing
    $State.title = Get-Line $s.title
    $State.artist = Get-Line $s.artist
    $State.album = Get-Line $s.album
    $State.durationMs = [long]$s.durationMs
    $pos = [double]$s.positionMs
    if ($State.playing) { $pos += ([DateTime]::UtcNow - $script:SpiceAt).TotalMilliseconds }
    $State.positionMs = [long][Math]::Max(0, [Math]::Min($pos, $State.durationMs))
    $State.links = $s.links
    $State.liked = [bool]$s.liked
    if ($s.next -and $s.next.title) {
        $mine = $script:NextArt -and $script:NextArt.url -ceq [string]$s.next.cover
        $State.next = [ordered]@{ title = Get-Line $s.next.title; artist = Get-Line $s.next.artist; cover = $(if ($mine) { "/api/art?next=$($script:NextArt.n)" } else { '' }) }
    }
    Note-Changes ([string]$s.uri)
}

# play/pause, next, previous, like: through Spotify when Spicetify is connected, else through Windows
# What came of a command: ok (it was handed over or done), how (spicetify: written into the socket, Spotify says nothing back; windows: the
# system's own answer), confirmed (only Windows tells whether Spotify did it). Nothing here repeats a command: a toggle or a like twice undoes itself.
function Invoke-Control([string]$cmd) {
    if (Test-SpiceLive) {
        if (Send-Ws ($Utf8.GetBytes((@{ type = 'cmd'; cmd = $cmd } | ConvertTo-Json -Compress)))) {
            Log "Spotify: «$cmd» передана через Spicetify (ответа от Spotify не будет)"
            return [ordered]@{ ok = $true; how = 'spicetify'; confirmed = $false }
        }
        Log "Spotify: «$cmd» не ушла: связь со Spicetify оборвалась" 'warn'   # nothing was sent: Windows may take it
    }
    if ($cmd -eq 'like') { Log 'лайк из OBS работает только со Spicetify' 'warn'; return [ordered]@{ ok = $false; how = 'none'; confirmed = $false } }
    $session = Find-Session
    if (-not $session) { Log "Spotify: «$cmd» некуда отправить, Spotify не найден" 'warn'; return [ordered]@{ ok = $false; how = 'none'; confirmed = $false } }
    $op = switch ($cmd) { 'toggle' { $session.TryTogglePlayPauseAsync() } 'next' { $session.TrySkipNextAsync() } 'prev' { $session.TrySkipPreviousAsync() } }
    # a hung Spotify must not hold the server for the full 3 s. No answer in time is neither a refusal nor a success: it may still be done
    $task = Start-Read $op ([bool])
    if (-not $task.Wait(500)) {
        Log "Spotify: «$cmd» отправлена через Windows, ответа нет: выполнилась ли, не знаю" 'warn'
        return [ordered]@{ ok = $false; how = 'windows'; confirmed = $false; unknown = $true }
    }
    $ok = $task.Result
    Log "Spotify: «$cmd» через Windows$(if (-not $ok) { ', Spotify отказал' })"
    return [ordered]@{ ok = [bool]$ok; how = 'windows'; confirmed = [bool]$ok }
}

# ---------------------------------------------------------------- settings and templates on disk
# They must survive a power cut and must never be replaced by garbage. A read error (a locked file) is
# thrown; contents that are not a JSON object fall back to the previous copy, .bak.
function Read-JsonFile([string]$path) {
    if (-not (Test-Path -LiteralPath $path)) { return $null }
    $text = [System.IO.File]::ReadAllText($path, $Utf8)
    if ($text.TrimStart()[0] -ne '{') { return $null }   # not StartsWith: it skips over NUL bytes
    try { $null = $text | ConvertFrom-Json } catch { return $null }
    return $text
}

function Load-Json([string]$path) {
    $text = Read-JsonFile $path
    if ($null -ne $text) { return $text }
    $name = Split-Path $path -Leaf
    $text = Read-JsonFile "$path.bak"
    if ($null -ne $text) { Log "$name повреждён или пропал, беру прошлую копию $name.bak" 'warn'; return $text }
    if (Test-Path -LiteralPath $path) {
        Move-Item -LiteralPath $path "$path.broken" -Force
        Log "$name повреждён, а копии нет: отложил в $name.broken" 'err'
    }
    return $null
}

function Save-Json([string]$path, [string]$text) {
    $tmp = "$path.tmp"
    $bytes = $Utf8.GetBytes($text)
    $file = [System.IO.File]::Create($tmp)
    try { $file.Write($bytes, 0, $bytes.Length); $file.Flush($true) } finally { $file.Dispose() }   # on the disk, not in the cache
    if ($null -ne (Read-JsonFile $path)) {
        for ($i = 1; ; $i++) {   # Windows does not replace a file somebody has open: OBS's script or a virus scanner, for a moment
            try { [System.IO.File]::Replace($tmp, $path, "$path.bak"); return }
            catch { if ($i -ge 20) { throw }; Start-Sleep -Milliseconds 10 }
        }
    }
    if (Test-Path -LiteralPath $path) { Move-Item -LiteralPath $path "$path.broken" -Force }   # the good .bak stays
    [System.IO.File]::Move($tmp, $path)
}

# the revision of the template list: a page saving over a list it has not seen is refused
function Get-Rev([string]$text) {
    return -join ([System.Security.Cryptography.MD5]::Create().ComputeHash($Utf8.GetBytes($text)) | ForEach-Object { $_.ToString('x2') })
}
function Get-Presets {
    $text = Load-Json $PresetsFile
    if ($null -eq $text) { return '{"presets":[]}' }
    return $text
}

# ---------------------------------------------------------------- tiny HTTP server
$Static = @{
    '/' = @('editor/settings.html', 'text/html; charset=utf-8')
    '/settings.html' = @('editor/settings.html', 'text/html; charset=utf-8')
    '/settings.css' = @('editor/settings.css', 'text/css; charset=utf-8')
    '/settings-data.js' = @('editor/settings-data.js', 'text/javascript; charset=utf-8')
    '/settings-controls.js' = @('editor/settings-controls.js', 'text/javascript; charset=utf-8')
    '/settings-templates.js' = @('editor/settings-templates.js', 'text/javascript; charset=utf-8')
    '/settings-save.js' = @('editor/settings-save.js', 'text/javascript; charset=utf-8')
    '/settings-preview.js' = @('editor/settings-preview.js', 'text/javascript; charset=utf-8')
    '/settings-tools.js' = @('editor/settings-tools.js', 'text/javascript; charset=utf-8')
    '/settings-report.js' = @('editor/settings-report.js', 'text/javascript; charset=utf-8')
    '/settings-main.js' = @('editor/settings-main.js', 'text/javascript; charset=utf-8')
    '/toast.html' = @('toast.html', 'text/html; charset=utf-8')
    '/dock' = @('dock.html', 'text/html; charset=utf-8')
    '/img/logo.svg' = @('img/logo.svg', 'image/svg+xml')
    '/img/logo-full.svg' = @('img/logo-full.svg', 'image/svg+xml')
    '/img/favicon.svg' = @('img/favicon.svg', 'image/svg+xml')
    '/presets.js' = @('presets.js', 'text/javascript; charset=utf-8')
    '/icons.js' = @('icons.js', 'text/javascript; charset=utf-8')
    '/fonts.js' = @('fonts.js', 'text/javascript; charset=utf-8')
    '/look.js' = @('look.js', 'text/javascript; charset=utf-8')
    '/qr.js' = @('qr.js', 'text/javascript; charset=utf-8')
    '/demo-tracks.js' = @('demo-tracks.js', 'text/javascript; charset=utf-8')
}

function Send($stream, [int]$code, [string]$type, [byte[]]$body, [string]$extra = '') {
    $reason = @{ 200 = 'OK'; 202 = 'Accepted'; 400 = 'Bad Request'; 403 = 'Forbidden'; 404 = 'Not Found'; 409 = 'Conflict'; 413 = 'Payload Too Large'; 500 = 'Internal Server Error'; 502 = 'Bad Gateway' }[$code]
    $head = "HTTP/1.1 $code $reason`r`nContent-Type: $type`r`nContent-Length: $($body.Length)`r`n" +
            "$extra" + "Cache-Control: no-store`r`nX-Frame-Options: SAMEORIGIN`r`nContent-Security-Policy: frame-ancestors 'self'`r`nConnection: close`r`n`r`n"
    $h = [System.Text.Encoding]::ASCII.GetBytes($head)
    $stream.Write($h, 0, $h.Length)
    if ($body.Length) { $stream.Write($body, 0, $body.Length) }
}

# Takes what has arrived on a waiting connection and never waits for more: $null while the request is not
# all here, an empty method when it never will be.
$Chunk = New-Object byte[] 65536
function Read-Request($conn) {
    while ($true) {
        $req = $conn.req
        if (-not $req) {
            $text = [System.Text.Encoding]::ASCII.GetString($conn.buf.GetBuffer(), 0, [int][Math]::Min($conn.buf.Length, 16384))
            $end = $text.IndexOf("`r`n`r`n")
            if ($end -ge 0) {
                $lines = $text.Substring(0, $end) -split "`r`n"
                $parts = $lines[0] -split ' '
                $target = [string]$parts[1]
                $length = 0
                foreach ($l in $lines) { if ($l -match '^Content-Length:\s*(\d{1,9})\s*$') { $length = [int]$Matches[1] } }
                $limit = if ($target -like '/api/presets*') { 20MB } else { 2MB }   # templates carry their own pictures
                $tooBig = $length -gt $limit
                if ($tooBig) { $length = 0 }
                $headers = @{}
                foreach ($l in $lines | Select-Object -Skip 1) { if ($l -match '^([^:]+):\s*(.*)$') { $headers[$Matches[1].ToLowerInvariant()] = $Matches[2] } }
                # a POST from a foreign page is refused in Handle: its body is not waited for
                $o = [string]$headers['origin']
                if ($parts[0] -eq 'POST' -and $o -and $o -ne "http://127.0.0.1:$Port" -and $o -ne "http://localhost:$Port") { $length = 0 }
                $req = $conn.req = @{ method = $parts[0]; path = ($target -split '\?')[0]; target = $target; body = $null; ua = [string]$headers['user-agent']; headers = $headers; tooBig = $tooBig; head = $end + 4; length = $length }
            }
            elseif ($conn.buf.Length -ge 16384) { return @{ method = '' } }
        }
        if ($req -and $conn.buf.Length -ge $req.head + $req.length) {
            $req.body = New-Object byte[] $req.length
            [Array]::Copy($conn.buf.GetBuffer(), $req.head, $req.body, 0, $req.length)
            return $req
        }
        if ($conn.client.Available -le 0) { return $null }
        $n = $conn.stream.Read($Chunk, 0, [Math]::Min($conn.client.Available, $Chunk.Length))
        if ($n -le 0) { return $null }
        $conn.buf.Write($Chunk, 0, $n)
    }
}

# ---------------------------------------------------------------- Google Fonts, cached on disk
# Google is not always reachable (from Russia especially): each font is fetched once through here and
# then served from fonts-cache\, so the toast keeps its fonts offline.
$FontBundle = Join-Path $Root 'fonts'          # shipped with the program
$FontCache = Join-Path $DataDir 'fonts-cache'   # anything else, fetched once
[System.Net.ServicePointManager]::SecurityProtocol = [System.Net.SecurityProtocolType]::Tls12

# A download does not hold up the loop: the connection waits in $FontJobs until the answer is there.
$FontHttp = $null
$FontJobs = New-Object System.Collections.Generic.List[object]
$FontFails = @{}   # url -> when it failed; not retried for 10 minutes

function Send-FontBody($stream, [byte[]]$bytes, [bool]$css) {
    if (-not $css) { Send $stream 200 'font/woff2' $bytes; return }
    Send $stream 200 'text/css; charset=utf-8' $Utf8.GetBytes($Utf8.GetString($bytes).Replace('https://fonts.gstatic.com/', '/fonts/file/'))
}

# from the program folder or the cache at once, else from Google later
function Request-Font($client, $stream, [string]$url, [string]$rel, [bool]$css) {
    $rel = $rel -replace '/', [System.IO.Path]::DirectorySeparatorChar
    $file = Join-Path $FontCache $rel
    foreach ($have in (Join-Path $FontBundle $rel), $file) {
        if (Test-Path -LiteralPath $have) { Send-FontBody $stream ([System.IO.File]::ReadAllBytes($have)) $css; return }
    }
    if ($FontFails[$url] -and ([DateTime]::UtcNow - $FontFails[$url]).TotalMinutes -lt 10) { Send $stream 502 'text/plain' @(); return }
    if ($FontJobs.Count -ge 16) { Send $stream 502 'text/plain' @(); return }
    if (-not $script:FontHttp) {
        $script:FontHttp = New-Object System.Net.Http.HttpClient
        $script:FontHttp.Timeout = [TimeSpan]::FromSeconds(10)
        $script:FontHttp.MaxResponseContentBufferSize = 5MB
        # a current browser's agent, or Google answers with old formats instead of woff2
        $null = $script:FontHttp.DefaultRequestHeaders.TryAddWithoutValidation('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36')
    }
    $FontJobs.Add(@{ client = $client; stream = $stream; url = $url; file = $file; css = $css; task = $script:FontHttp.GetAsync($url) })
    $script:KeepClient = $true
}

function Complete-Fonts {
    for ($i = $FontJobs.Count - 1; $i -ge 0; $i--) {
        $job = $FontJobs[$i]
        if (-not $job.task.IsCompleted) { continue }
        $FontJobs.RemoveAt($i)
        try {
            $bytes = $null
            try {
                if ($job.task.IsCanceled) { throw 'время вышло' }
                $resp = $job.task.GetAwaiter().GetResult()
                $null = $resp.EnsureSuccessStatusCode()
                # a provider's stub page answers 200 too: keep only what looks like CSS or a font
                $type = [string]$resp.Content.Headers.ContentType.MediaType
                if ($type -notmatch '^(text/css|font/|application/(font|x-font|octet-stream))') { throw "вместо шрифта пришло «$type»" }
                $bytes = $resp.Content.ReadAsByteArrayAsync().Result
                $null = New-Item -ItemType Directory -Force -Path (Split-Path $job.file)
                [System.IO.File]::WriteAllBytes($job.file, $bytes)
                Log "шрифты: скачан и сохранён $(Split-Path $job.file -Leaf)"
            } catch {
                $FontFails[$job.url] = [DateTime]::UtcNow
                Log "шрифты: не скачать $($job.url) ($_)" 'warn'
                $bytes = $null
            }
            if ($bytes) { Send-FontBody $job.stream $bytes $job.css } else { Send $job.stream 502 'text/plain' @() }
        } catch { }   # the page may have gone meanwhile
        finally { $job.client.Close() }
    }
}

function Send-Font($client, $stream, [string]$target) {
    if ($target -like '/fonts/css?*') {
        $query = $target.Substring('/fonts/css?'.Length)
        $md5 = [System.Security.Cryptography.MD5]::Create()
        $name = -join ($md5.ComputeHash($Utf8.GetBytes($query)) | ForEach-Object { $_.ToString('x2') })
        Request-Font $client $stream "https://fonts.googleapis.com/css2?$query" "$name.css" $true
        return
    }
    if ($target -notlike '/fonts/file/*') { Send $stream 404 'text/plain' @(); return }
    $path = $target.Substring('/fonts/file/'.Length)
    if ($path -notmatch '^[A-Za-z0-9_./-]+$' -or $path.Contains('..')) { Send $stream 404 'text/plain' @(); return }
    Request-Font $client $stream "https://fonts.gstatic.com/$path" "files/$path" $false
}

# A POST of a JSON object into one of the two stores. Answers 400 when it is not an object, 409 when the editor read an older
# copy ($current gives the text its revision is compared with; $needRev: a POST with no revision is refused too), 500 when the
# write fails. Returns the saved text, or $null when it has already answered.
function Save-Posted($stream, $req, [string]$file, [string]$what, [string]$fileWhat, [bool]$needRev, [scriptblock]$current) {
    $text = $Utf8.GetString($req.body)
    $obj = $text.TrimStart()[0] -eq '{'
    try { $null = $text | ConvertFrom-Json } catch { $obj = $false }
    if (-not $obj) { Send $stream 400 'text/plain' @(); return $null }
    $seen = [string]$req.headers['x-rev']
    try {
        if (($seen -or $needRev) -and $seen -ne (Get-Rev (& $current))) { Send $stream 409 'text/plain' @(); return $null }
        Save-Json $file $text
    }
    catch {
        Log "$what не сохранились: $($_.Exception.Message)" 'err'
        Send $stream 500 'application/json; charset=utf-8' $Utf8.GetBytes((@{ error = "Не удалось записать $fileWhat`: $($_.Exception.Message)" } | ConvertTo-Json -Compress)); return $null
    }
    return $text
}

function Handle($client, $req) {
    $stream = $client.GetStream()
    if (-not $req.method) { return }
    # a foreign domain resolved to 127.0.0.1 (DNS rebinding) must not reach the API
    if ([string]$req.headers['host'] -notin @("127.0.0.1:$Port", "localhost:$Port")) { Send $stream 403 'text/plain' @(); return }
    if ($req.tooBig) { Send $stream 413 'text/plain' @(); return }
    # writes only from our own pages (or a tool with no Origin): a web page must not change what viewers see
    $o = [string]$req.headers['origin']
    $own = -not $o -or $o -eq "http://127.0.0.1:$Port" -or $o -eq "http://localhost:$Port"
    if ($req.method -eq 'POST' -and -not $own) { Log "отклонён запрос с чужой страницы: $o $($req.path)" 'warn'; Send $stream 403 'text/plain' @(); return }
    if ($req.target -like '/fonts/*') {
        # browsers say where a request comes from; <img> or <link> on a foreign page sends no Origin
        if ([string]$req.headers['sec-fetch-site'] -in @('cross-site', 'same-site') -or -not $own) { Send $stream 403 'text/plain' @(); return }
        try { Send-Font $client $stream $req.target } catch { Send $stream 502 'text/plain' @() }
        return
    }
    switch ($req.path) {
        '/api/now' {
            # note who watches: the OBS source, a browser tab
            # the toast page asks with ?from=toast: the dock and the editor in the same browser are not the toast
            $isToast = $req.target -match 'from=toast'; $pk = "$($req.ua)|$isToast"
            $last = $Pollers[$pk]
            if ($isToast -and (-not $last -or ([DateTime]::UtcNow - $last).TotalSeconds -gt 10)) {
                $who = if ($req.ua -match 'OBS') { 'OBS' } else { 'браузер' }
                $chrome = if ($req.ua -match 'Chrome/(\d+)') { "Chromium $($Matches[1])" } else { $req.ua }
                Log "тост подключился: $who, $chrome"
            }
            if ($Pollers.Count -gt 50) { $Pollers.Clear() }
            $Pollers[$pk] = [DateTime]::UtcNow
            # for the status line of the settings and the dock: when the toast in OBS last reported
            $State.pinned = [bool]($ToastState -and $ToastState.obs -and $ToastState.pinned)
            $State.place = if ($ToastState -and $ToastState.obs) { $ToastState.place } # where the source stands in the frame, for the editor's preview
            $State.cardPlace = if ($CardState -and $CardState.obs) { $CardState.place }
            $State.toastAgoMs = if ($ToastState -and $ToastState.obs) { [long]([DateTime]::UtcNow - $ToastSeen).TotalMilliseconds } else { -1 }
            $State.cardAgoMs = if ($CardState -and $CardState.obs) { [long]([DateTime]::UtcNow - $CardSeen).TotalMilliseconds } else { -1 }
            $State.scriptOk = [bool](($ToastState -and $ToastState.script) -or ($CardState -and $CardState.script))
            $State.toasts = Get-ToastCount
            # the script rewrites it every 2 s while OBS runs: an old file says nothing
            $State.script = $null
            if (([DateTime]::UtcNow - [IO.File]::GetLastWriteTimeUtc($RelayFile)).TotalSeconds -lt 6) {
                try { $State.script = [IO.File]::ReadAllText($RelayFile) | ConvertFrom-Json } catch { }
            }
            Send $stream 200 'application/json; charset=utf-8' $Utf8.GetBytes(($State | ConvertTo-Json -Compress -Depth 4))
        }
        '/api/art' {
            if ($req.target -like '*[?]next=*') { if ($NextArt) { Send $stream 200 $NextArt.type $NextArt.bytes } else { Send $stream 404 'text/plain' @() } }
            elseif ($ArtBytes) { Send $stream 200 $ArtType $ArtBytes } else { Send $stream 404 'text/plain' @() }
        }
        '/spicetify' { Open-Spice $client $stream $req }
        '/api/song' { $song = Get-Song; if (-not $song) { $song = 'Сейчас ничего не играет' }; Send $stream 200 'text/plain; charset=utf-8' $Utf8.GetBytes($song) }
        '/api/open' {
            # the dock asks for the editor in a window of its own: a popup of OBS has no icon and takes the whole screen
            if ($req.method -ne 'POST') { Send $stream 403 'text/plain' @(); return }
            $url = "http://127.0.0.1:$Port/?dock"
            try { Start-Process 'msedge' -ArgumentList "--app=$url", '--window-size=1280,860' -ErrorAction Stop }
            catch { try { Start-Process $url -ErrorAction Stop } catch { Log "редактор не открылся: $_" 'warn'; Send $stream 500 'text/plain' @(); return } }
            Send $stream 200 'application/json' $Utf8.GetBytes('{"ok":true}')
        }
        '/api/cmd' {
            # the dock (or a bot) asks the toast to show, hide, pin or show the card; the toast picks it up on its next poll
            $cmd = ''
            try { $cmd = [string]($Utf8.GetString($req.body) | ConvertFrom-Json).cmd } catch { }
            if ($req.method -ne 'POST' -or $cmd -notin @('toast.show', 'toast.hide', 'toast.toggle', 'toast.pin', 'toast.pinon', 'toast.unpin', 'card.show', 'card.hide', 'card.toggle')) { Send $stream 400 'text/plain' @(); return }
            $n = if ($State.cmd) { $State.cmd.n + 1 } else { [DateTimeOffset]::Now.ToUnixTimeSeconds() }   # grows across restarts too
            $State.cmd = [ordered]@{ n = $n; cmd = $cmd }
            $State.cmds = @(@($State.cmds) + $State.cmd | Select-Object -Last 8)
            Log "команда «$cmd» из пульта"
            Send $stream 200 'application/json' $Utf8.GetBytes('{"ok":true}')
        }
        '/api/control' {
            if ($req.method -ne 'POST') { Send $stream 403 'text/plain' @(); return }
            $cmd = ''
            $id = ''
            try { $in = $Utf8.GetString($req.body) | ConvertFrom-Json; $cmd = [string]$in.cmd; if ($in.id) { $id = "$cmd $($in.id)" } } catch { }
            if ($cmd -notin @('toggle', 'next', 'prev', 'like')) { Send $stream 400 'text/plain' @(); return }
            # one hotkey reaches every toast source in OBS with the same id: run it once, answer all alike
            $now = [DateTime]::UtcNow
            foreach ($k in @($Presses.Keys)) { if (($now - $Presses[$k].at).TotalSeconds -gt 60) { $Presses.Remove($k) } }
            if ($id -and $Presses.Contains($id)) { $res = $Presses[$id].res }
            else {
                $res = [ordered]@{ ok = $false; how = 'none'; confirmed = $false }
                try { $res = Invoke-Control $cmd } catch { Log "Spotify: «$cmd» не удалось: $_" 'err' }
                if ($id) {
                    $Presses[$id] = @{ res = $res; at = $now }
                    while ($Presses.Count -gt 64) { $Presses.Remove(@($Presses.Keys)[0]) }
                }
            }
            Send $stream $(if ($res.ok) { 200 } elseif ($res.unknown) { 202 } else { 409 }) 'application/json' $Utf8.GetBytes((ConvertTo-Json -InputObject $res -Compress))
        }
        '/api/log' {
            if ($req.method -eq 'POST') {
                try {
                    $in = $Utf8.GetString($req.body) | ConvertFrom-Json
                    foreach ($e in @($in.entries)) { if ($e) { $src = [string]$e.src; if ($src -eq 'сервер') { $src = 'тост' }; Log ([string]$e.msg) ([string]$e.lvl) $src ([long]$e.t) } }
                    $freshCard = $CardState -and $CardState.obs -and ([DateTime]::UtcNow - $CardSeen).TotalSeconds -lt 6
                    if ($in.card -and ($in.card.obs -or -not $freshCard)) { $script:CardState = $in.card; $script:CardSeen = [DateTime]::UtcNow }
                    # a card-only page sends no toast state; a browser tab must not hide the report of the toast in OBS
                    $fresh = $ToastState -and $ToastState.obs -and ([DateTime]::UtcNow - $ToastSeen).TotalSeconds -lt 6
                    if ($in.state -and $in.state.obs -and $in.state.page) { $ToastPages[[string]$in.state.page] = [DateTime]::UtcNow }
                    if ($in.state -and ($in.state.obs -or -not $fresh)) { $script:ToastState = $in.state; $script:ToastSeen = [DateTime]::UtcNow }
                } catch { }
                Send $stream 200 'application/json' $Utf8.GetBytes('{"ok":true}')
            } else {
                $brief = $req.target -match '[?&]brief'
                $out = [ordered]@{
                    now = [DateTimeOffset]::Now.ToUnixTimeMilliseconds()
                    entries = @(if (-not $brief) { $Log.ToArray() })   # the dock asks every 1.5 s and reads no journal
                    problems = @(if (-not $brief) { $Problems.Values })
                    ads = $Ads
                    toastAgoMs = if ($ToastState) { [long]([DateTime]::UtcNow - $ToastSeen).TotalMilliseconds } else { -1 }
                    toast = $ToastState
                    card = if ($CardState -and ([DateTime]::UtcNow - $CardSeen).TotalSeconds -lt 6) { $CardState } else { $null }
                    toasts = Get-ToastCount
                    source = $State.source
                    player = $State.player
                    version = $Version
                    dataDir = $DataDir
                    # for the report to the developer; the casts drop what PowerShell hangs on every line Get-Content gives
                    system = if (-not $brief) { [ordered]@{
                        os = "$([Environment]::OSVersion.Version)"
                        ps = "$($PSVersionTable.PSVersion)"
                        clients = @($Pollers.Keys | ForEach-Object { $_ -replace '\|(True|False)$', '' })
                        errors = @(Get-Content -LiteralPath (Join-Path $DataDir 'server-error.log') -Tail 30 -Encoding UTF8 -ErrorAction SilentlyContinue | ForEach-Object { "$_" })
                    } }
                }
                Send $stream 200 'application/json; charset=utf-8' $Utf8.GetBytes((ConvertTo-Json -InputObject $out -Depth 5 -Compress))
            }
        }
        '/api/settings' {
            if ($req.method -eq 'POST') {
                # an editor that read older settings must not overwrite newer ones; one that sends no revision is let through
                $text = Save-Posted $stream $req $SettingsFile 'настройки' 'файл настроек' $false { $now = Load-Json $SettingsFile; if ($null -eq $now) { '{}' } else { $now } }
                if ($null -eq $text) { return }
                Note-Settings $text
                $State.settingsRev++
                # the OBS script watches this small file and opens settings.json only when it changes
                try { [System.IO.File]::WriteAllText($SavedFile, "$Born $($State.settingsRev)") } catch { }
                Log "настройки сохранены ($($req.body.Length) байт)"
                Send $stream 200 'application/json' $Utf8.GetBytes('{"ok":true}') "X-Rev: $(Get-Rev $text)`r`n"
            } else {
                try { $text = Load-Json $SettingsFile }
                catch { Log "настройки не читаются: $($_.Exception.Message)" 'err'; Send $stream 500 'text/plain' @(); return }
                if ($null -eq $text) { $text = '{}' }
                Send $stream 200 'application/json; charset=utf-8' $Utf8.GetBytes($text) "X-Rev: $(Get-Rev $text)`r`n"
            }
        }
        '/api/presets' {
            if ($req.method -eq 'POST') {
                $text = Save-Posted $stream $req $PresetsFile 'шаблоны' 'файл шаблонов' $true { Get-Presets }
                if ($null -eq $text) { return }
                Send $stream 200 'application/json' $Utf8.GetBytes('{"ok":true}') "X-Rev: $(Get-Rev $text)`r`n"
            } else {
                try { $text = Get-Presets }
                catch { Log "шаблоны не читаются: $($_.Exception.Message)" 'err'; Send $stream 500 'text/plain' @(); return }
                Send $stream 200 'application/json; charset=utf-8' $Utf8.GetBytes($text) "X-Rev: $(Get-Rev $text)`r`n"
            }
        }
        default {
            $f = $Static[$req.path]
            if (-not $f -and $req.path -cmatch '^/covers/[a-z0-9-]+\.webp$' -and (Test-Path -LiteralPath (Join-Path $Root $req.path))) { $f = @($req.path, 'image/webp') }   # pictures of the preview's tracks
            if ($f) { Send $stream 200 $f[1] ([System.IO.File]::ReadAllBytes((Join-Path $Root $f[0]))) }
            else { Send $stream 404 'text/plain' @() }
        }
    }
}

try {
    Add-Type -Namespace Toast -Name Console -MemberDefinition @'
[DllImport("kernel32.dll")] public static extern System.IntPtr GetStdHandle(int h);
[DllImport("kernel32.dll")] public static extern bool GetConsoleMode(System.IntPtr h, out uint m);
[DllImport("kernel32.dll")] public static extern bool SetConsoleMode(System.IntPtr h, uint m);
'@
    $hIn = [Toast.Console]::GetStdHandle(-10); [uint32]$mode = 0
    if ([Toast.Console]::GetConsoleMode($hIn, [ref]$mode)) { $null = [Toast.Console]::SetConsoleMode($hIn, ($mode -band (-bnot 0x40)) -bor 0x80) }
} catch { }

$listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $Port)
# Started by OBS right after a restart, the previous server may still be on its way out: wait for the port a while.
$tries = if ($ParentPid) { 15 } else { 1 }
for ($i = 1; ; $i++) {
    try { $listener.Start(); break }
    catch {
        if ($i -ge $tries) {
            $ours = try { (Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:$Port/api/now" -TimeoutSec 3).Content -match '"version"' } catch { $false }
            if ($ours) { Write-Host "Порт $Port уже занят: TunaToast уже запущен (например, скриптом в OBS). Это окно можно закрыть." }
            else {
                $busy = "Порт $Port занят другой программой: закройте её, иначе TunaToast не заработает."
                Write-Host $busy
                Save-Failure $busy ''
            }
            exit 0
        }
        Start-Sleep -Seconds 1
    }
}
$Alive = New-Object System.Threading.Mutex($false, "TunaToast-$Port")   # held until the process ends
# The mutex says the process exists, not that it still answers: the hotkeys script watches this count move.
$BeatFile = Join-Path $DataDir 'alive.txt'
$beats = 0; $beatAt = [DateTime]::MinValue
# when this process was made, in ms since 1970: the script checks it before it ends a server that seems stuck, so that a process number
# handed out again to another program is never taken for ours
$Born = try { [DateTimeOffset]::new((Get-Process -Id $PID).StartTime.ToUniversalTime()).ToUnixTimeMilliseconds() } catch { 0 }
Write-Host "TunaToast $Version"
Write-Host "Настройки:        http://127.0.0.1:$Port/   (откройте в браузере)"
Write-Host "Тост для OBS:     http://127.0.0.1:$Port/toast.html?only=toast   (источник «Браузер», 640 x 260)"
Write-Host "QR для OBS:       http://127.0.0.1:$Port/toast.html?only=card    (источник «Браузер», 640 x 520)"
Write-Host "Файлы настроек:   $DataDir"
Write-Host "Пока окно открыто, тост работает. Закройте окно, чтобы остановить."
Log "сервер запущен: порт $Port, PowerShell $($PSVersionTable.PSVersion), Windows $([Environment]::OSVersion.Version)"

try { $text = Load-Json $SettingsFile; if ($text) { Note-Settings $text } } catch { }
$waiting = New-Object System.Collections.Generic.List[object]   # accepted, the request not all here yet
$pass = New-Object System.Diagnostics.Stopwatch
$sincePoll = New-Object System.Diagnostics.Stopwatch   # not the clock: it can be moved back
$failures = 0
$lastError = ''
$lastParentCheck = [DateTime]::UtcNow
while ($true) {
    $pass.Restart()
    if (([DateTime]::UtcNow - $beatAt).TotalSeconds -ge 5) {
        $beatAt = [DateTime]::UtcNow
        try { [System.IO.File]::WriteAllText($BeatFile, "$PID $((++$beats)) $Born $Version") } catch { }
    }
    if ($ParentPid -and ([DateTime]::UtcNow - $lastParentCheck).TotalSeconds -ge 5) {
        $lastParentCheck = [DateTime]::UtcNow
        try { $null = [System.Diagnostics.Process]::GetProcessById($ParentPid) } catch { Write-Now ''; Log 'OBS закрыт, сервер останавливается'; exit 0 }
    }
    try { Read-Spice } catch { Close-Spice "ошибка разбора: $_" }
    try { Complete-Cover } catch { $CoverJob = $null; Log "обложка из Spotify не получена: $_" 'warn' }
    Complete-Fonts
    if ($SpiceFresh -or -not $sincePoll.IsRunning -or $sincePoll.ElapsedMilliseconds -ge 500) {
        $SpiceFresh = $false
        $live = Test-SpiceLive
        if ($live -and (($SpiceState.hasTrack -and $SpiceState.title) -or $SpiceState.ad)) {
            try { Update-FromSpice } catch { Close-Spice "непонятные данные: $_" }
        } else {
            $State.source = 'windows'; $State.links = $null; $State.liked = $false
            # Spicetify has only gone quiet: its track address is not Windows' key, and comparing the two would read as a skip
            if ($ArtKey.StartsWith('spotify:')) { $ArtKey = '' }
            try { Update-State; $lastError = ''; $failures = 0 }
            catch {
                $State.hasTrack = $false
                if (++$failures -ge 10) { $Manager = $null; $failures = 0 }
                if ("$_" -ne $lastError) { $lastError = "$_"; Log "чтение SMTC не удалось: $_" 'err' }
            }
        }
        Write-Now (Get-Song)
        $sincePoll.Restart()   # after the read, so that a slow one does not run back to back
    }
    # a request is handled once all of it is here: browsers open spare connections and say nothing
    while ($listener.Pending()) {
        # a connection dropped at this very moment must not end the server
        $client = $null
        try {
            $client = $listener.AcceptTcpClient(); $client.SendTimeout = 5000
            $waiting.Add(@{ client = $client; stream = $client.GetStream(); buf = (New-Object System.IO.MemoryStream); req = $null; at = [DateTime]::UtcNow; began = $null })
        } catch {
            if ($client) { $client.Close() }
            Log "соединение оборвалось при подключении: $_" 'warn'
            Start-Sleep -Milliseconds 25; break
        }
    }
    while ($waiting.Count -gt 64) { $waiting[0].client.Close(); $waiting.RemoveAt(0) }
    for ($i = 0; $i -lt $waiting.Count; $i++) {
        $w = $waiting[$i]
        $req = $null; $gone = $false
        try {
            if ($w.client.Available -gt 0) {
                if (-not $w.began) { $w.began = [DateTime]::UtcNow }
                $req = Read-Request $w
            }
            if (-not $req) { $gone = $w.client.Client.Poll(0, [System.Net.Sockets.SelectMode]::SelectRead) -and $w.client.Available -eq 0 }
        } catch { $gone = $true }
        if ($req) {
            $waiting.RemoveAt($i); $i--
            $KeepClient = $false
            try { Handle $w.client $req }
            catch {
                # the page has gone without waiting for its answer: nothing to say. Anything else is our trouble
                $e = $_.Exception.GetBaseException()
                if ($e -isnot [System.Net.Sockets.SocketException] -and $e -isnot [ObjectDisposedException]) { Log "не ответил на $($req.path): $($e.Message)" 'warn' }
            }
            finally { if (-not $KeepClient) { $w.client.Close() } }
            continue
        }
        # silent: 10 s; started: 2 s for the headers, 10 s with the body
        $late = if ($w.began) { ([DateTime]::UtcNow - $w.began).TotalSeconds -gt $(if ($w.req) { 10 } else { 2 }) } else { ([DateTime]::UtcNow - $w.at).TotalSeconds -gt 10 }
        if ($gone -or $late) { $w.client.Close(); $waiting.RemoveAt($i); $i-- }
    }
    # the toast goes blank when the loop stalls: leave a trace of it
    if ($pass.ElapsedMilliseconds -gt 1000) { Log "проход сервера занял $($pass.ElapsedMilliseconds) мс" }
    # sleep until something arrives, or the next look at Spotify is due
    $ms = 501 - $sincePoll.ElapsedMilliseconds
    if ($CoverJob -or $FontJobs.Count) { $ms = [Math]::Min($ms, 30) }
    if ($ms -le 0) { continue }
    $read = New-Object System.Collections.ArrayList
    $null = $read.Add($listener.Server)
    foreach ($w in $waiting) { $null = $read.Add($w.client.Client) }
    if ($Spice) { $null = $read.Add($Spice.client.Client) }
    try { [System.Net.Sockets.Socket]::Select($read, $null, $null, [int]($ms * 1000)) } catch { Start-Sleep -Milliseconds 25 }
    # Select blocks without pumping messages, and this thread is STA: without a pump the finalizer thread gets stuck
    # releasing COM objects, and handles and memory pile up for as long as the server runs.
    [void][System.Threading.Thread]::CurrentThread.Join(0)
}
