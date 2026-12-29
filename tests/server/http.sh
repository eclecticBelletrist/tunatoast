# any FAIL line, or a crashed check, gives a failing exit code
if [ "$1" != run ]; then t=$(mktemp); bash "$0" run 2>&1 | tee "$t"; ! grep -qE '^FAIL|Traceback' "$t"; r=$?; rm "$t"; exit $r; fi
# The checks spoil and delete the settings in $D, so it must be a folder made for them, never the real one
T=$(realpath -e "${TMPDIR:-/tmp}") && D=$(realpath -e "${D:?the DataDir of the server under test}") || exit 1
case "$D" in "$T"/?*) ;; *) echo "FAIL $D is not inside $T: a server started with -DataDir of a temporary folder is needed"; exit 1 ;; esac
B=http://127.0.0.1:8797
chk0=$(curl -s "$B/api/log?brief" | python3 -I -c 'import sys,json,os; print(os.path.realpath(json.load(sys.stdin)["dataDir"]))')
[ "$chk0" = "$D" ] || { echo "FAIL the server on 8797 works with $chk0, not with $D"; exit 1; }
c() { curl -s -o /dev/null -w "%{http_code}" "$@"; }
chk() { [ "$2" = "$3" ] && echo "ok   $1" || echo "FAIL $1 got $2 want $3"; }
chk "foreign Host (rebinding)" $(c -H "Host: evil.example:8797" $B/api/now) 403
chk "own Host" $(c $B/api/now) 200
chk "settings POST foreign origin" $(c -X POST -H "Origin: https://evil.example" -H "Content-Type: text/plain" -d '{"cardLink":"x"}' $B/api/settings) 403
chk "foreign origin POST is refused without waiting for its body" $(c -m 5 -X POST -H "Origin: https://evil.example" -H "Content-Length: 1500000" --data-binary @/dev/null $B/api/settings) 403
chk "settings POST own origin" $(c -X POST -H "Origin: http://127.0.0.1:8797" -d '{"a":1}' $B/api/settings) 200
chk "settings POST again (bak)" $(c -X POST -H "Origin: http://127.0.0.1:8797" -d '{"a":2}' $B/api/settings) 200
chk "settings read back" "$(curl -s $B/api/settings)" '{"a":2}'
REV=$(curl -si $B/api/settings | tr -d '\r' | sed -n 's/^X-Rev: //Ip')
chk "settings carry a revision" "$([ -n "$REV" ] && echo y)" y
chk "settings POST with a stale revision" $(c -X POST -H "Origin: http://127.0.0.1:8797" -H "X-Rev: 00" -d '{"a":9}' $B/api/settings) 409
chk "settings kept after a refused save" "$(curl -s $B/api/settings)" '{"a":2}'
chk "log POST foreign origin" $(c -X POST -H "Origin: https://evil.example" -d '{"entries":[]}' $B/api/log) 403
chk "too big body" $(c -X POST -H "Content-Length: 99999999" --data-binary @/dev/null $B/api/settings) 413
curl -s -X POST -H "Origin: http://127.0.0.1:8797" -d '{"entries":[{"msg":"<b>fake</b>","src":"сервер","lvl":"info","t":99999999999999}]}' $B/api/log >/dev/null
curl -s $B/api/log | python3 -I -c "import sys,json; d=json.load(sys.stdin); e=[x for x in d['entries'] if 'fake' in x['msg']][0]; print('ok   src rewritten' if e['src']=='тост' else 'FAIL src '+e['src']); print('ok   future t clamped' if e['t']<=d['now'] else 'FAIL t')"
h=$(curl -s -D - -o /dev/null $B/toast.html 2>/dev/null; curl -s -D - -o /dev/null $B/api/now)
echo "$h" | grep -qi "frame-ancestors 'self'" && echo "ok   frame-ancestors" || echo "FAIL frame-ancestors"
# settings and templates on disk; $D is the server's DataDir
P='Origin: http://127.0.0.1:8797'
chk "settings POST null refused" $(c -X POST -H "$P" -d 'null' $B/api/settings) 400
chk "settings POST array refused" $(c -X POST -H "$P" -d '[1]' $B/api/settings) 400
head -c 40 /dev/zero > "$D/settings.json"
chk "broken settings: the previous copy is served" "$(curl -s $B/api/settings)" '{"a":1}'
chk "broken settings: save" $(c -X POST -H "$P" -d '{"a":3}' $B/api/settings) 200
chk "broken settings: the good .bak stays" "$(cat "$D/settings.json.bak")" '{"a":1}'
head -c 40 /dev/zero > "$D/settings.json"; rm "$D/settings.json.bak"
chk "broken without a copy: defaults" "$(curl -s $B/api/settings)" '{}'
chk "broken without a copy: kept aside" "$(test -s "$D/settings.json.broken" && echo yes)" yes
REV=$(curl -si $B/api/settings | tr -d '\r' | sed -n 's/^X-Rev: //Ip')
chk "settings POST with the current revision" $(c -X POST -H "Origin: http://127.0.0.1:8797" -H "X-Rev: $REV" -d '{"a":3}' $B/api/settings) 200
rev() { curl -s -D - -o /dev/null $B/api/presets | tr -d '\r' | sed -n 's/^X-Rev: //p'; }
r1=$(rev)
chk "presets save with the current revision" $(c -X POST -H "$P" -H "X-Rev: $r1" -d '{"presets":[1]}' $B/api/presets) 200
chk "presets save over a newer list refused" $(c -X POST -H "$P" -H "X-Rev: $r1" -d '{"presets":[]}' $B/api/presets) 409
chk "the newer list stays" "$(curl -s $B/api/presets)" '{"presets":[1]}'
big=$(mktemp); { printf '{"presets":["'; head -c 5000000 /dev/zero | tr '\0' x; printf '"]}'; } > "$big"
chk "presets save without a revision refused" $(c -X POST -H "$P" -d '{"presets":[]}' $B/api/presets) 409
chk "5 MB of templates accepted" $(c -X POST -H "$P" -H "X-Rev: $(rev)" --data-binary @"$big" $B/api/presets) 200
chk "5 MB of settings refused" $(c -X POST -H "$P" --data-binary @"$big" $B/api/settings) 413
rm "$big"
# idle connections must not hold the server
for i in 1 2 3 4 5 6 7 8 9 10; do (exec 3<>/dev/tcp/127.0.0.1/8797; sleep 6) & done
sleep 0.3
chk "10 idle connections: still answers at once" "$(c --max-time 1.5 $B/api/now)" 200
# half a request must not hold the others; a request in pieces is still answered
(exec 3<>/dev/tcp/127.0.0.1/8797; printf 'GET /api/now HTTP/1.1\r\n' >&3; sleep 4) &
sleep 0.3
chk "half a request: others are answered at once" "$(c --max-time 0.7 $B/api/now)" 200
ans() { timeout 5 head -1 <&3 | tr -d '\r'; }
chk "a request in two pieces" "$(exec 3<>/dev/tcp/127.0.0.1/8797; printf 'GET /api/now HTTP/1.1\r\nHo' >&3; sleep 0.4; printf 'st: 127.0.0.1:8797\r\n\r\n' >&3; ans)" "HTTP/1.1 200 OK"
chk "a body in two pieces" "$(exec 3<>/dev/tcp/127.0.0.1/8797; printf 'POST /api/cmd HTTP/1.1\r\nHost: 127.0.0.1:8797\r\nContent-Length: 19\r\n\r\n{"cmd":' >&3; sleep 0.4; printf '"card.hide"}' >&3; ans)" "HTTP/1.1 200 OK"
start=$(date +%s)
chk "half a request is dropped, not answered" "$(exec 3<>/dev/tcp/127.0.0.1/8797; printf 'GET /api/now HT' >&3; timeout 6 cat <&3 | head -1)" ""
chk "and within about 2 s" "$(test $(($(date +%s) - start)) -le 4 && echo yes)" yes
chk "song says so without track" "$(curl -s $B/api/song)" "Сейчас ничего не играет"
chk "cmd bad" $(c -X POST -d '{"cmd":"rm"}' $B/api/cmd) 400
chk "cmd ok" $(c -X POST -H "Origin: http://127.0.0.1:8797" -d '{"cmd":"card.show"}' $B/api/cmd) 200
chk "cmd foreign" $(c -X POST -H "Origin: https://evil.example" -d '{"cmd":"card.show"}' $B/api/cmd) 403
# one press, one call to the player. Every page of every source posts the press with its id; the stub has no Spotify, so each real
# call leaves one «некуда отправить» line in the log
calls() { curl -s $B/api/log | python3 -I -c "import sys,json; print(sum('некуда отправить' in e['msg'] for e in json.load(sys.stdin)['entries']))"; }
ctl() { c -X POST -H "Origin: http://127.0.0.1:8797" -d "$1" $B/api/control >/dev/null; }
n0=$(calls)
for id in p-1 p-2 p-1 p-2; do ctl "{\"cmd\":\"toggle\",\"id\":\"$id\"}"; done
chk "two presses delivered A1 B1 A2 B2 reach the player twice" $(( $(calls) - n0 )) 2
n0=$(calls)
ctl '{"cmd":"toggle","id":"q-1"}'; ctl '{"cmd":"toggle","id":"q-2"}'; ctl '{"cmd":"toggle"}'; ctl '{"cmd":"toggle","id":"q-1"}'; ctl '{"cmd":"toggle","id":"q-2"}'
chk "a click without an id between deliveries: exactly three" $(( $(calls) - n0 )) 3
n0=$(calls)
ctl '{"cmd":"toggle"}'; ctl '{"cmd":"toggle"}'
chk "clicks without an id are never merged" $(( $(calls) - n0 )) 2
n0=$(calls)
ctl '{"cmd":"toggle","id":"r-1"}'; ctl '{"cmd":"next","id":"r-1"}'; ctl '{"cmd":"toggle","id":"r-1"}'
chk "the same id with another command is another press" $(( $(calls) - n0 )) 2
# two toast sources in OBS answer in turn; the server says how many, so the dock does not pass one off for the other
rep() { c -X POST -H "Origin: http://127.0.0.1:8797" -d "{\"entries\":[],\"state\":{\"obs\":true,\"page\":\"$1\"}}" $B/api/log >/dev/null; }
toasts() { curl -s $B/api/$1 | python3 -I -c "import sys,json; print(json.load(sys.stdin).get('toasts'))"; }
rep aaa; rep aaa
chk "one toast page is one" "$(toasts log)" 1
rep bbb; rep aaa
chk "two pages are two, in the journal" "$(toasts log)" 2
chk "and in /api/now" "$(toasts now)" 2
# the hotkeys script of an old OBS leaves a file, /api/now passes it on while it is fresh
printf '{"v":1,"state":{"v":1,"scene":"S","card":true},"cmds":[{"n":7,"cmd":"toast.show","id":"1-7"}]}' >"$D/script.json"
chk "relay file is passed on" "$(curl -s $B/api/now | python3 -I -c "import sys,json; s=json.load(sys.stdin).get('script') or {}; print(s['state']['scene'], s['cmds'][0]['cmd'])")" "S toast.show"
touch -d '1 minute ago' "$D/script.json"
chk "a stale relay file is not" "$(curl -s $B/api/now | python3 -I -c "import sys,json; print(json.load(sys.stdin).get('script'))")" "None"
printf 'garbage' >"$D/script.json"
chk "a torn relay file is not" "$(curl -s $B/api/now | python3 -I -c "import sys,json; print(json.load(sys.stdin).get('script'))")" "None"
rm "$D/script.json"
chk "fonts for a foreign page refused" $(c -H "Sec-Fetch-Site: cross-site" "$B/fonts/css?family=Onest") 403
chk "fonts for another local port refused" $(c -H "Sec-Fetch-Site: same-site" "$B/fonts/css?family=Onest") 403
curl -s $B/api/now | python3 -I -c "import sys,json; d=json.load(sys.stdin); print('ok   cmd in state' if d['cmd']['cmd']=='card.show' and d['cmd']['n']-d['cmds'][0]['n']==1 else 'FAIL cmd '+str(d.get('cmd'))); print('ok   toastAgoMs present' if 'toastAgoMs' in d else 'FAIL toastAgoMs'); print('ok   cmds list' if [c['cmd'] for c in d['cmds']]==['card.hide','card.show'] else 'FAIL cmds '+str(d.get('cmds')))"
# the count the script watches carries the process number and when the process was made
chk "alive.txt: pid, count, birth time in ms and version" "$(tr -d '\r\n' <"$D/alive.txt" | grep -cE '^[0-9]+ [0-9]+ 1[0-9]{12} [0-9.]+$')" 1
chk "alive.txt: the birth time is this process's" "$(python3 -I -c "import sys,time; p,c,b,v=open('$D/alive.txt').read().split(); print(abs(time.time()*1000-int(b))<3600*1000)")" True
chk "bundled font css" $(c "$B/fonts/css?family=Golos+Text:wght@400;500;600&display=swap") 200
f=$(curl -s "$B/fonts/css?family=Golos+Text:wght@400;500;600&display=swap" | grep -o "/fonts/file/[^)]*" | head -1)
chk "bundled font file" $(c "$B$f") 200
