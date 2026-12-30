#!/usr/bin/env bash
# Runs what GitHub runs for each push (.github/workflows/ci.yml), on Debian or Ubuntu, such as the Linux of a Chromebook.
#   tools/run-ci.sh setup            once: installs Node 22, Playwright and its Chromium (about 1 GB; asks for sudo)
#   tools/run-ci.sh                  everything
#   tools/run-ci.sh check            the license, denylist, provenance and sign-off checks
#   tools/run-ci.sh unit             the unit tests, in three time zones
#   tools/run-ci.sh browser [name]   the browser tests, or only those named, such as: browser links emacsview
# What the tests print is kept in ~/serita-ci.log; the screen shows the progress and what failed.
set -uo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
home="$HOME/.local/share/serita-ci"
log="$HOME/serita-ci.log"
node_version=v22.24.0
export PATH="$home/node/bin:$PATH"
export PLAYWRIGHT="$home/lib/node_modules/playwright"
failed=()

say() { printf '%s  %s\n' "$(date +%H:%M:%S)" "$*"; }
stop() { printf 'Stopped: %s\n' "$*" >&2; exit 1; }

setup() {
  set -e
  local name="node-$node_version-linux-x64.tar.xz"
  [[ "$(uname -m)" == x86_64 ]] || stop "this script installs Node for x86_64, and this computer is $(uname -m)"
  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT
  say "1 of 3  Node $node_version"
  sudo apt-get update -q
  sudo apt-get install -y -q curl xz-utils fonts-liberation
  curl -fL --proto '=https' --retry 3 --progress-bar -o "$tmp/$name" "https://nodejs.org/dist/$node_version/$name"
  curl -fsSL --proto '=https' --retry 3 -o "$tmp/sums" "https://nodejs.org/dist/$node_version/SHASUMS256.txt"
  (cd "$tmp" && grep " $name\$" sums | sha256sum -c --quiet -) || stop "$name does not have the checksum nodejs.org gives for it"
  mkdir -p "$home/node"
  tar -xJf "$tmp/$name" -C "$home/node" --strip-components=1
  say "2 of 3  Playwright"
  npm install --global --prefix "$home" playwright
  say "3 of 3  Chromium and the system libraries it needs"
  "$home/bin/playwright" install --with-deps chromium
  say "Ready: tools/run-ci.sh"
}

# step TITLE COMMAND...: runs a command into the log and notes whether it failed
step() {
  local title="$1"; shift
  say "$title"
  if ! "$@" >> "$log" 2>&1; then failed+=("$title"); say "    FAILED"; fi
}

check() { step "Checks" npm run check; }
unit() { local tz; for tz in UTC America/New_York Pacific/Auckland; do step "Unit tests, $tz" env TZ="$tz" npm test; done; }

# In six parts one after another, as GitHub does side by side: the longest tests run a share in each part, and would reach their time limit in one piece
browser() {
  [[ -d "$PLAYWRIGHT" ]] || stop "run this first: tools/run-ci.sh setup"
  local jobs=1 part
  if (("$(nproc)" >= 4)); then jobs=2; fi
  if (($#)); then run_part "Browser tests: $*" "$@" --jobs "$jobs"; return; fi
  for part in 1 2 3 4 5 6; do run_part "Browser tests, part $part of 6" --part "$part/6" --jobs "$jobs"; done
}
run_part() {
  local title="$1"; shift
  say "$title"
  if ! node test/browser/all.mjs "$@" 2>&1 | tee -a "$log" | grep --line-buffered -vE '^ +(ok|console) '; then failed+=("$title"); fi
}

main() {
  cd "$root" || exit 1
  [[ "$(node -v 2>/dev/null)" == v22.* ]] || stop "run this first: tools/run-ci.sh setup"
  : > "$log"
  case "${1-all}" in
    all) check; unit; browser ;;
    check) check ;;
    unit) unit ;;
    browser) shift; browser "$@" ;;
  esac
  if ((${#failed[@]} == 0)); then say "All passed"; return 0; fi
  say "Failed: $(IFS=,; echo "${failed[*]}")"
  grep -hE '^not ok|^Failed: ' "$log" | sed 's/^/    /' | sort -u | head -n 40
  say "The details are in $log"
  return 1
}

case "${1-all}" in
  setup) setup ;;
  all | check | unit | browser) main "$@" ;;
  *) sed -n '2,8s/^# \{0,1\}//p' "${BASH_SOURCE[0]}"; exit 2 ;;
esac
