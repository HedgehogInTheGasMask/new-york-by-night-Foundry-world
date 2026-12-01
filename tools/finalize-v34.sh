#!/usr/bin/env bash
# Replace world.zip in v3.4.0 with the rebuilt archive, then publish the release.
set -uo pipefail
cd "$(dirname "$0")/.."

OWNER=HedgehogInTheGasMask
REPO=new-york-by-night-Foundry-world
TAG=v3.4.0
ZIP=dist/v3.4.0/world.zip
API="https://api.github.com/repos/$OWNER/$REPO"

GH_TOKEN=$(printf 'protocol=https\nhost=github.com\n\n' | git credential fill | grep '^password=' | cut -d= -f2)
export GH_TOKEN
[ -z "$GH_TOKEN" ] && { echo "no token"; exit 1; }
auth=(-H "Authorization: token $GH_TOKEN" -H "Accept: application/vnd.github+json")

# draft releases are not reachable through /releases/tags, so list them instead
RID=$(curl -s "${auth[@]}" "$API/releases?per_page=30" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const list=JSON.parse(s);const r=list.find(x=>x.tag_name==='$TAG');console.log(r?r.id:'')})")
echo "release id: $RID"
[ -z "$RID" ] && { echo "release not found"; exit 1; }

AID=$(curl -s "${auth[@]}" "$API/releases/$RID/assets" | tr '}' '\n' | grep '"name": "world.zip"' | grep -o '"id": *[0-9]*' | tr -dc '0-9')
if [ -n "$AID" ]; then
  echo "delete old world.zip asset $AID"
  curl -s -X DELETE "${auth[@]}" "$API/releases/assets/$AID" -o /dev/null -w "  -> HTTP %{http_code}\n"
fi

size=$(stat -c %s "$ZIP")
echo "upload world.zip ($size bytes)"
curl -sS --fail -X POST "${auth[@]}" \
  -H 'Content-Type: application/octet-stream' \
  --data-binary @"$ZIP" \
  "https://uploads.github.com/repos/$OWNER/$REPO/releases/$RID/assets?name=world.zip" \
  -o build/up34-world.zip.json -w "  -> HTTP %{http_code}, %{speed_upload} B/s\n"
grep -q '"state": *"uploaded"' build/up34-world.zip.json && echo "  ok world.zip" || { echo "  FAILED"; head -c 400 build/up34-world.zip.json; exit 1; }

echo "== publish (draft=false)"
printf '{"draft":false}' > build/rel34-publish.json
curl -s -X PATCH "${auth[@]}" -H 'Content-Type: application/json' -d @build/rel34-publish.json "$API/releases/$RID" -o build/rel34-result.json -w "  -> HTTP %{http_code}\n"
node -e "const r=require('./build/rel34-result.json');console.log(JSON.stringify({tag:r.tag_name,draft:r.draft,published:r.published_at,url:r.html_url},null,1))"
echo "== assets"
curl -s "${auth[@]}" "$API/releases/$RID/assets" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{for(const a of JSON.parse(s))console.log(String(a.size).padStart(11),a.state,a.name)})"
