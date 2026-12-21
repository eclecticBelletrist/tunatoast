#!/usr/bin/env bash
# From the project root, use a new directory for each run.
set -eu
if [[ -z ${FFMPEG:-} ]] && ! command -v ffmpeg >/dev/null; then
  for bin in /nix/store/*-ffmpeg*-bin/bin/ffmpeg; do
    if [[ -x "$bin" ]]; then export FFMPEG="$bin"; break; fi
  done
fi
runner=run
if [[ ${1:-} == --parity ]]; then runner=parity; shift; fi
if [[ ${1:-} == --workflows ]]; then runner=workflows; shift; fi
exec systemd-run --user --scope -p MemoryHigh=3G -p MemoryMax=4G -p MemorySwapMax=0 -p CPUWeight=50 \
  nice -n 10 ionice -c3 node "tests/visual/$runner.mjs" "$@"
