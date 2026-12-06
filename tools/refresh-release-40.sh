#!/usr/bin/env bash
# Replace every asset of the published v4.0.0 release with the rebuilt files
# (blank-password login fix, WebP world and 1.1.0 assets module).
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

asset_id() {
  curl -s "${auth[@]}" "$API/releases/$RID/assets" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const a=JSON.parse(s).find(x=>x.name===process.argv[1]);console.log(a?a.id:"")})' "$1"
}

upload() {
  local f="$1" name size id try
  name=$(basename "$f")
  size=$(stat -c %s "$f")
  id=$(asset_id "$name")
  if [ -n "$id" ]; then
    echo "delete old $name (asset $id)"
    curl -s -X DELETE "${auth[@]}" "$API/releases/assets/$id" -w "  delete HTTP %{http_code}\n"
  fi
  for try in 1 2 3 4 5; do
    echo "upload $name ($size bytes, try $try)"
    curl -sS --fail --http1.1 --retry 3 -X POST "${auth[@]}" \
      -H 'Content-Type: application/octet-stream' \
      --data-binary @"$f" \
      "https://uploads.github.com/repos/$OWNER/$REPO/releases/$RID/assets?name=$name" \
      -o "build/refresh40-$name.json" -w "  -> HTTP %{http_code}, %{speed_upload} B/s, %{time_total}s\n"
    if grep -q '"state": *"uploaded"' "build/refresh40-$name.json"; then
      echo "  ok $name"
      return 0
    fi
    echo "  retry"
    head -c 300 "build/refresh40-$name.json"; echo
    sleep 5
  done
  echo "  FAILED $name"
  return 1
}

echo "== upload"
fail=0
for f in world.zip world.json module.json goldwater-assets.zip SHA256SUMS.txt world.zip.sha256 RELEASE-NOTES.md; do
  upload "$DIST/$f" || fail=1
done

echo "== assets now"
curl -s "${auth[@]}" "$API/releases/$RID" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s);console.log("draft:",r.draft,"prerelease:",r.prerelease,"tag:",r.tag_name,"url:",r.html_url);for(const a of r.assets)console.log(" ",a.name,a.size,a.state)})'
exit $fail
