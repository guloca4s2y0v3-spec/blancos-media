#!/bin/sh
# Take the first video asset of release "kino-queue" (by number prefix), publish it as a Reel, then delete the asset.
# Runs in GitHub Actions (env: GH_TOKEN, FB_PAGE_TOKEN, IG_USER_ID).
set -e
TAG=kino-queue
NAME=$(gh release view "$TAG" --json assets --jq '[.assets[].name | select(endswith(".mp4"))] | sort_by(split("-")[0] | tonumber) | .[0] // empty')
[ -n "$NAME" ] || { echo "очередь пуста"; exit 0; }
echo "публикую: $NAME"
mkdir -p /tmp/kino
gh release download "$TAG" -p "$NAME" -D /tmp/kino --clobber
jq -r --arg n "$NAME" '.[$n] // ._default' kino/queue.json > /tmp/kino/caption.txt
node kino/ig-file.mjs "/tmp/kino/$NAME" /tmp/kino/caption.txt
gh release delete-asset "$TAG" "$NAME" -y
echo "удалено с GitHub: $NAME"
