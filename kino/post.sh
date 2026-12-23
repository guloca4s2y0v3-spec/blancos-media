#!/bin/sh
# Next video from release "kino-queue" -> put into repo videos/ -> Instagram fetches it by raw GitHub URL
# -> after publishing: delete the file from the repo and the asset from the queue.
# Runs in GitHub Actions (env: GH_TOKEN, FB_PAGE_TOKEN, IG_USER_ID, GITHUB_REPOSITORY).
set -e
TAG=kino-queue
REPO=$GITHUB_REPOSITORY
NAME=$(gh release view "$TAG" --json assets --jq '[.assets[].name | select(endswith(".mp4"))] | sort_by(split("-")[0] | tonumber) | .[0] // empty')
[ -n "$NAME" ] || { echo "очередь пуста"; exit 0; }
echo "публикую: $NAME"
mkdir -p /tmp/kino
gh release download "$TAG" -p "$NAME" -D /tmp/kino --clobber
jq -r --arg n "$NAME" '.[$n] // ._default' kino/queue.json > /tmp/kino/caption.txt
FILE="videos/kino-$NAME"
cleanup() {
  SHA=$(gh api "repos/$REPO/contents/$FILE" --jq .sha 2>/dev/null || true)
  [ -n "$SHA" ] && gh api -X DELETE "repos/$REPO/contents/$FILE" -f message="remove $FILE" -f sha="$SHA" >/dev/null && echo "файл удалён из репозитория"
  true
}
trap cleanup EXIT
printf '{"message":"add %s","content":"' "$FILE" > /tmp/kino/body.json
base64 -w0 "/tmp/kino/$NAME" >> /tmp/kino/body.json
printf '"}' >> /tmp/kino/body.json
gh api -X PUT "repos/$REPO/contents/$FILE" --input /tmp/kino/body.json >/dev/null
URL="https://raw.githubusercontent.com/$REPO/main/$FILE"
echo "на GitHub: $URL"
sleep 20
node kino/ig-url.mjs "$URL" /tmp/kino/caption.txt
gh release delete-asset "$TAG" "$NAME" -y
echo "удалено из очереди: $NAME"
