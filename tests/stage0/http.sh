B=http://127.0.0.1:8797
c() { curl -s -o /dev/null -w "%{http_code}" "$@"; }
chk() { [ "$2" = "$3" ] && echo "ok   $1" || echo "FAIL $1 got $2 want $3"; }
chk "foreign Host (rebinding)" $(c -H "Host: evil.example:8797" $B/api/now) 403
chk "own Host" $(c $B/api/now) 200
chk "settings POST foreign origin" $(c -X POST -H "Origin: https://evil.example" -H "Content-Type: text/plain" -d '{"cardLink":"x"}' $B/api/settings) 403
chk "settings POST own origin" $(c -X POST -H "Origin: http://127.0.0.1:8797" -d '{"a":1}' $B/api/settings) 200
chk "settings POST again (bak)" $(c -X POST -H "Origin: http://127.0.0.1:8797" -d '{"a":2}' $B/api/settings) 200
chk "settings read back" "$(curl -s $B/api/settings)" '{"a":2}'
chk "log POST foreign origin" $(c -X POST -H "Origin: https://evil.example" -d '{"entries":[]}' $B/api/log) 403
chk "too big body" $(c -X POST -H "Content-Length: 99999999" --data-binary @/dev/null $B/api/settings) 413
curl -s -X POST -H "Origin: http://127.0.0.1:8797" -d '{"entries":[{"msg":"<b>fake</b>","src":"сервер","lvl":"info","t":99999999999999}]}' $B/api/log >/dev/null
curl -s $B/api/log | python3 -I -c "import sys,json; d=json.load(sys.stdin); e=[x for x in d['entries'] if 'fake' in x['msg']][0]; print('ok   src rewritten' if e['src']=='тост' else 'FAIL src '+e['src']); print('ok   future t clamped' if e['t']<=d['now'] else 'FAIL t')"
h=$(curl -s -D - -o /dev/null $B/toast.html 2>/dev/null; curl -s -D - -o /dev/null $B/api/now)
echo "$h" | grep -qi "frame-ancestors 'self'" && echo "ok   frame-ancestors" || echo "FAIL frame-ancestors"
# stage 1
chk "song empty without track" "$(curl -s $B/api/song)" ""
chk "cmd bad" $(c -X POST -d '{"cmd":"rm"}' $B/api/cmd) 400
chk "cmd ok" $(c -X POST -H "Origin: http://127.0.0.1:8797" -d '{"cmd":"card.show"}' $B/api/cmd) 200
chk "cmd foreign" $(c -X POST -H "Origin: https://evil.example" -d '{"cmd":"card.show"}' $B/api/cmd) 403
curl -s $B/api/now | python3 -I -c "import sys,json; d=json.load(sys.stdin); print('ok   cmd in state' if d['cmd']=={'n':1,'cmd':'card.show'} else 'FAIL cmd '+str(d.get('cmd'))); print('ok   toastAgoMs present' if 'toastAgoMs' in d else 'FAIL toastAgoMs')"
chk "bundled font css" $(c "$B/fonts/css?family=Golos+Text:wght@400;500;600&display=swap") 200
f=$(curl -s "$B/fonts/css?family=Golos+Text:wght@400;500;600&display=swap" | grep -o "/fonts/file/[^)]*" | head -1)
chk "bundled font file" $(c "$B$f") 200
