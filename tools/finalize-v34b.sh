#!/usr/bin/env bash
# Finish v3.4.0: replace world.zip, upload goldwater-assets.zip if missing, publish.
set -uo pipefail
cd "$(dirname "$0")/.."

OWNER=HedgehogInTheGasMask
REPO=new-york-by-night-Foundry-world
TAG=v3.4.0
API="https://api.github.com/repos/$OWNER/$REPO"

GH_TOKEN=$(printf 'protocol=https\nhost=github.com\n\n' | git credential fill | grep '^password=' | cut -d= -f2)
export GH_TOKEN
[ -z "$GH_TOKEN" ] && { echo "no token"; exit 1; }
auth=(-H "Authorization: token $GH_TOKEN" -H "Accept: application/vnd.github+json")

RID=$(curl -sS "${auth[@]}" "$API/releases?per_page=30" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const l=JSON.parse(s);const r=l.find(x=>x.tag_name==='$TAG');console.log(r?r.id:'')})")
echo "release id: $RID"
[ -z "$RID" ] && exit 1

assets() { curl -sS "${auth[@]}" "$API/releases/$RID/assets"; }

drop() {
  local name="$1" id
  id=$(assets | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const a=JSON.parse(s);const x=a.find(y=>y.name==='$name');console.log(x?x.id:'')})")
  if [ -n "$id" ]; then echo "delete $name ($id)"; curl -sS -X DELETE "${auth[@]}" "$API/releases/assets/$id" -o /dev/null -w "  -> HTTP %{http_code}\n"; fi
}

put() {
  local f="$1" name size have
  name=$(basename "$f"); size=$(stat -c %s "$f")
  have=$(assets | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const a=JSON.parse(s);const x=a.find(y=>y.name==='$name');console.log(x?x.size:'')})")
  if [ "$have" = "$size" ]; then echo "skip $name ($size already uploaded)"; return 0; fi
  [ -n "$have" ] && drop "$name"
  for attempt in 1 2 3; do
    echo "upload $name ($size bytes), attempt $attempt"
    curl -sS --fail --http1.1 --connect-timeout 30 --speed-time 120 --speed-limit 1024 \
      -X POST "${auth[@]}" -H 'Content-Type: application/octet-stream' \
      --data-binary @"$f" \
      "https://uploads.github.com/repos/$OWNER/$REPO/releases/$RID/assets?name=$name" \
      -o "build/up34-$name.json" -w "  -> HTTP %{http_code}, %{speed_upload} B/s\n" && \
      grep -q '"state": *"uploaded"' "build/up34-$name.json" && { echo "  ok $name"; return 0; }
    sleep 5
  done
  echo "  FAILED $name"; return 1
}

put dist/v3.4.0/world.json
put dist/v3.4.0/module.json
put dist/v3.4.0/fxmaster.json
put dist/v3.4.0/fxmaster-5.0.1.zip
put dist/v3.4.0/world.zip
put dist/goldwater-assets.zip

echo "== publish (draft=false)"
printf '{"draft":false}' > build/rel34-publish.json
curl -sS -X PATCH "${auth[@]}" -H 'Content-Type: application/json' -d @build/rel34-publish.json "$API/releases/$RID" -o build/rel34-result.json -w "  -> HTTP %{http_code}\n"
node -e "const r=require('./build/rel34-result.json');console.log(JSON.stringify({tag:r.tag_name,draft:r.draft,published:r.published_at,url:r.html_url},null,1))"
echo "== assets"
assets | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{for(const a of JSON.parse(s))console.log(String(a.size).padStart(11),a.state,a.name)})"
