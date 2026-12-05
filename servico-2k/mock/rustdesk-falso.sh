#!/bin/sh
# RustDesk de mentira para teste: imita --get-id, --password e --config.
D="$(dirname "$0")"
case "$1" in
 --get-id) echo 482913075;;
 --password) echo "$2" > "$D/senha-aplicada.txt";;
 --config) echo "$2" > "$D/config-aplicada.txt";;
esac
