#!/usr/bin/env bash
# Create the v3.9.0 release (draft), upload its six assets, publish it and report the result.
set -uo pipefail
cd "$(dirname "$0")/.."

OWNER=HedgehogInTheGasMask
REPO=new-york-by-night-Foundry-world
TAG=v3.9.0
DIST=dist/v3.9.0
API="https://api.github.com/repos/$OWNER/$REPO"

GH_TOKEN=$(printf 'protocol=https\nhost=github.com\n\n' | git credential fill | grep '^password=' | cut -d= -f2)
export GH_TOKEN
[ -z "$GH_TOKEN" ] && { echo "no token"; exit 1; }

auth=(-H "Authorization: token $GH_TOKEN" -H "Accept: application/vnd.github+json")

echo "== find or create release $TAG"
RID=$(curl -s "${auth[@]}" "$API/releases/tags/$TAG" | grep -m1 '"id":' | tr -dc '0-9')
if [ -z "$RID" ]; then
  node -e "const fs=require('fs');const body=fs.readFileSync('docs/RELEASE-NOTES-3.9.0.md','utf8');fs.writeFileSync('build/rel39.json',JSON.stringify({tag_name:'v3.9.0',name:'Goldwater cuckold 3.9.0',draft:true,prerelease:false,body}))"
  RID=$(curl -s -X POST "${auth[@]}" -H 'Content-Type: application/json' -d @build/rel39.json "$API/releases" | grep -m1 '"id":' | tr -dc '0-9')
fi
echo "release id: $RID"
[ -z "$RID" ] && { echo "no release id"; exit 1; }

upload() {
  local f="$1" name size have try
  name=$(basename "$f")
  size=$(stat -c %s "$f")
  have=$(curl -s "${auth[@]}" "$API/releases/$RID/assets" | tr '}' '\n' | grep "\"name\": \"$name\"" | grep -o '"size": *[0-9]*' | tr -dc '0-9')
  if [ "$have" = "$size" ]; then echo "skip $name ($size bytes already uploaded)"; return 0; fi
  for try in 1 2 3 4; do
    echo "upload $name ($size bytes, try $try)"
    curl -sS --fail --http1.1 --retry 3 -X POST "${auth[@]}" \
      -H 'Content-Type: application/octet-stream' \
      --data-binary @"$f" \
      "https://uploads.github.com/repos/$OWNER/$REPO/releases/$RID/assets?name=$name" \
      -o "build/up39-$name.json" -w "  -> HTTP %{http_code}, %{speed_upload} B/s\n"
    grep -q '"state": *"uploaded"' "build/up39-$name.json" && { echo "  ok $name"; return 0; }
    echo "  retry $name"; sleep 5
  done
  echo "  FAILED $name"; head -c 300 "build/up39-$name.json"; echo
}

echo "== upload"
upload "$DIST/world.json"
upload "$DIST/module.json"
upload "$DIST/fxmaster.json"
upload "$DIST/fxmaster-5.0.1.zip"
upload "$DIST/world.zip"
upload "dist/v3.9.0/goldwater-assets.zip"

echo "== publish"
curl -s -X PATCH "${auth[@]}" -H 'Content-Type: application/json' \
  -d '{"draft":false,"prerelease":false}' "$API/releases/$RID" -o build/rel39-published.json
grep -o '"draft": *[a-z]*' build/rel39-published.json | head -1
grep -o '"html_url": *"[^"]*"' build/rel39-published.json | head -1

echo "== assets"
curl -s "${auth[@]}" "$API/releases/$RID/assets" | grep -E '"name"|"size"|"state"'
