#!/bin/sh
# Stamp a new build id into index.html and version.txt so open displays reload themselves.
set -e
cd "$(dirname "$0")"
v=$(date -u +%Y%m%d%H%M%S)
sed -i "s/const BUILD='[^']*'/const BUILD='$v'/" index.html
printf '%s\n' "$v" > version.txt
echo "build $v"
