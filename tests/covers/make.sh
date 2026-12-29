#!/usr/bin/env bash
# make.sh PICTURE NAME : a square picture of any size -> tests/covers/originals/NAME.webp (1024 px, kept in the repository, not in the archive of a release)
# and app/covers/NAME.webp (400 px, with room above the largest a cover gets in the editor on a sharp screen); without the data cameras and editors leave in it
# make.sh NAME : app/covers/NAME.webp again from the original
[[ $# = [12] && ${!#} =~ ^[a-z0-9-]+$ ]] || { echo 'make.sh [PICTURE] name-in-small-letters'; exit 1; }
T=$(cd "$(dirname "$0")" && pwd); O="$T/../../app/covers/${!#}.webp"; M="$T/originals/${!#}.webp"; mkdir -p "$T/originals" "$(dirname "$O")"
enc=(-strip -define webp:method=6 -define webp:use-sharp-yuv=true -quality 90)
[ $# = 1 ] || magick "$1" -background white -alpha remove -resize '1024x1024^' -gravity center -extent 1024x1024 "${enc[@]}" "$M" || exit 1
magick "$M" -resize 400x400 "${enc[@]}" "$O" && ls -l "$M" "$O"
