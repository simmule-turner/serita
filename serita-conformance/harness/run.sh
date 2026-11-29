#!/bin/sh
# Runs every case in cases/ in its own Emacs process; writes results/<id>.json.
cd "$(dirname "$0")/.." || exit 1
mkdir -p results
n=0; bad=0
for f in cases/*.json; do
  id=$(basename "$f" .json)
  n=$((n+1))
  ORACLE_CASE="$f" timeout 30 emacs -Q --batch -l harness/oracle.el \
    </dev/null >"results/$id.json" 2>/dev/null
  if [ $? -ne 0 ] || [ ! -s "results/$id.json" ]; then
    printf '{"id":"%s","crashed":true}\n' "$id" >"results/$id.json"
    bad=$((bad+1))
  fi
  printf '%s/%s %s\n' "$n" "$(ls cases/*.json | wc -l | tr -d ' ')" "$id"
done
echo "done: $n cases, $bad crashed or timed out"
echo "Now run: zip -r results.zip results   (or tar czf results.tgz results)"
