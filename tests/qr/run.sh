# the whole experiment: frames in headless Chromium (a private network, like run-tests.sh), decoded by ZXing-C++ in a nix-shell.
# bash tests/qr/run.sh OUTDIR   (a few minutes; run it under systemd-run with the limits of the project)
cd "$(dirname "$0")/../.." || exit 1
D=${1:?folder}
mkdir -p "$D"
unshare --map-current-user --keep-caps --net bash -c "ip link set lo up; node tests/live/srv.mjs 8799 600 >/dev/null 2>&1 & S=\$!; sleep 1; node tests/qr/frames.mjs '$D'; kill \$S"
nix-shell -p "python3.withPackages (ps: [ps.zxing-cpp ps.pillow])" --run "python3 -I tests/qr/decode.py '$D'"
