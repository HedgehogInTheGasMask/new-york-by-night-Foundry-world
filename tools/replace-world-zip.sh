#!/usr/bin/env bash
# Replace the world.zip asset of the published v4.0.0 release with the rebuilt archive
# (the rebuilt archive only differs in the repaired user password hashes).
set -uo pipefail
cd "$(dirname "$0")/.."

OWNER=HedgehogInTheGasMask
REPO=new-york-by-night-Foundry-world
TAG=v4.0.0
DIST=dist/v4.0.0
API="https://api.github.com/repos/$OWNER/$REPO"

GH_TOKEN=$(printf 'protocol=https\nhost=github.com\n\n' | git credential fill | grep '^password=' | cut -d= -f2)
export GH_TOKEN
[ -z "$GH_TOKEN" ] && { echo "no token"; exit 1; }
auth=(-H "Authorization: token $GH_TOKEN" -H "Accept: application/vnd.github+json")

RID=$(curl -s "${auth[@]}" "$API/releases/tags/$TAG" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).id)}catch{console.log("")}})')
echo "release id: $RID"
[ -z "$RID" ] && { echo "no release id"; exit 1; }

echo "== current assets =="
curl -s "${auth[@]}" "$API/releases/$RID/assets" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const a of JSON.parse(s))console.log(a.id,a.name,a.size,a.state)})'

AID=$(curl -s "${auth[@]}" "$API/releases/$RID/assets" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const a=JSON.parse(s).find(x=>x.name==="world.zip");console.log(a?a.id:"")})')
if [ -n "$AID" ]; then
  echo "== delete old world.zip asset $AID =="
  curl -s -X DELETE "${auth[@]}" "$API/releases/assets/$AID" -w "delete HTTP %{http_code}\n"
fi

size=$(stat -c %s "$DIST/world.zip")
for try in 1 2 3 4 5; do
  echo "upload world.zip ($size bytes, try $try)"
  curl -sS --fail --http1.1 --retry 3 -X POST "${auth[@]}" \
    -H 'Content-Type: application/octet-stream' \
    --data-binary @"$DIST/world.zip" \
    "https://uploads.github.com/repos/$OWNER/$REPO/releases/$RID/assets?name=world.zip" \
    -o "build/up40b-world.zip.json" -w "  -> HTTP %{http_code}, %{speed_upload} B/s, %{time_total}s\n"
  if grep -q '"state": *"uploaded"' "build/up40b-world.zip.json"; then
    echo "  ok world.zip"
    break
  fi
  echo "  retry"; head -c 300 "build/up40b-world.zip.json"; echo; sleep 5
done

echo "== assets after =="
curl -s "${auth[@]}" "$API/releases/$RID/assets" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const a of JSON.parse(s))console.log(a.id,a.name,a.size,a.state)})'
