#!/usr/bin/env bash
# Reinstall the 4.0.0 world on the remote Foundry host from its GitHub release, then launch it.
# Safe to run when the world is not active (setup API is reachable).
set -uo pipefail
cd "$(dirname "$0")/.."

HOST=http://132.243.125.175:30000
MANIFEST=https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v4.0.0/world.json
MODULE_MANIFEST=https://github.com/HedgehogInTheGasMask/new-york-by-night-Foundry-world/releases/download/v4.0.0/module.json
JAR=/tmp/host-cookies.txt
rm -f "$JAR"

post() { curl -s -m 120 -c "$JAR" -b "$JAR" -X POST -H 'Content-Type: application/json' -d "$1" "$HOST/setup"; }

echo "== setup reachable? =="
code=$(curl -s -m 15 -c "$JAR" -b "$JAR" -o /dev/null -w '%{http_code}' "$HOST/setup")
echo "GET /setup -> $code"
[ "$code" = "200" ] || { echo "setup not reachable (world active or admin password set)"; exit 1; }

echo "== installed packages =="
post '{"action":"getPackages"}' | head -c 600; echo

echo "== uninstall world =="
post '{"action":"uninstallPackage","type":"world","id":"goldwater-cuckold"}'; echo
for i in $(seq 1 20); do
  c=$(curl -s -m 10 -o /dev/null -w '%{http_code}' "$HOST/worlds/goldwater-cuckold/world.json")
  echo "  t+$((i*2))s world.json -> $c"
  [ "$c" = "404" ] && break
  sleep 2
done

echo "== reinstall assets module 1.1.0 =="
post '{"action":"uninstallPackage","type":"module","id":"goldwater-assets"}' >/dev/null; echo
for i in $(seq 1 30); do
  c=$(curl -s -m 10 -o /dev/null -w '%{http_code}' "$HOST/modules/goldwater-assets/module.json")
  [ "$c" = "404" ] && break
  sleep 2
done
post "{\"action\":\"installPackage\",\"type\":\"module\",\"id\":\"goldwater-assets\",\"manifest\":\"$MODULE_MANIFEST\"}" | head -c 400; echo
for i in $(seq 1 150); do
  c=$(curl -s -m 10 -o /dev/null -w '%{http_code}' "$HOST/modules/goldwater-assets/module.json")
  [ "$c" = "200" ] && break
  sleep 2
done
echo "  module.json -> $(curl -s -m 10 "$HOST/modules/goldwater-assets/module.json" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).version)}catch{console.log("?")}})')"

echo "== install world from $MANIFEST =="
for try in 1 2 3; do
  post "{\"action\":\"installPackage\",\"type\":\"world\",\"id\":\"goldwater-cuckold\",\"manifest\":\"$MANIFEST\"}" | head -c 400; echo
  ok=0
  for i in $(seq 1 90); do
    s=$(curl -s -m 10 -o /dev/null -w '%{http_code}' "$HOST/worlds/goldwater-cuckold/world.json")
    if [ "$s" = "200" ]; then ok=1; break; fi
    sleep 2
  done
  [ "$ok" = "1" ] && break
done
echo "== installed world.json =="
curl -s -m 15 "$HOST/worlds/goldwater-cuckold/world.json" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const w=JSON.parse(s);console.log("id",w.id,"version",w.version,"system",w.system,"title",w.title)}catch(e){console.log("bad json:",s.slice(0,200))}})'

echo "== launch world =="
post '{"action":"launchWorld","world":"goldwater-cuckold"}'; echo
for i in $(seq 1 60); do
  st=$(curl -s -m 10 "$HOST/api/status")
  echo "  t+$((i*3))s $st"
  case "$st" in *'"active":true'*) break;; esac
  sleep 3
done

echo "== login test (blank password) =="
for u in izwP751YJ7ojbD50 WNj5Mv29EjUwMEKH A6ghSlD2uLcOlabc mllSWt4OgtYF8BX7 iJp7VojQG8NAUt6d FOgTMXH22ZrZgQZX; do
  r=$(curl -s -m 20 -c "$JAR" -b "$JAR" -X POST -H 'Content-Type: application/json' -d "{\"action\":\"join\",\"userid\":\"$u\",\"password\":\"\"}" "$HOST/join")
  echo "  $u -> $r"
  case "$r" in *'"status":"success"'*) echo "LOGIN OK"; break;; esac
done
