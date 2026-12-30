#!/usr/bin/env bash
# Builds the Android app on Debian or Ubuntu, such as the Linux of a Chromebook, without Android Studio.
#   tools/build-apk.sh setup   once: installs Java, Node and unzip (with sudo), and Gradle and the Android SDK in ~/.local/share/serita-android
#   tools/build-apk.sh         builds and signs the APK, and puts it in ~/serita-apk
# The signing key is read from ~/.serita: serita-keystore-base64.txt and serita-keystore-password.txt, the two values the GitHub secrets hold.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
home="$HOME/.local/share/serita-android"
keys="$HOME/.serita"
out="$HOME/serita-apk"
gradle_version=8.7
gradle_sha=544c35d6bd849ae8a5ed0bcea39ba677dc40f49df7d1835561582da2009b961d
tools_build=11076708
tools_sha=2d2d50857e4eb553af5a6dc3ad507a17adf43d115264b1afc116f95c92e5e258
gradle="$home/gradle-$gradle_version/bin/gradle"
export ANDROID_HOME="$home/sdk"
sdkmanager="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
packages=("platforms;android-34" "build-tools;34.0.0")

say() { printf '%s  %s\n' "$(date +%H:%M:%S)" "$*"; }
stop() { printf 'Stopped: %s\n' "$*" >&2; exit 1; }
java_major() { java -version 2>&1 | sed -n 's/.*version "\([0-9]*\).*/\1/p' | head -n 1; }
need_java() {
  local v; v="$(java_major || true)"
  if ! [[ "$v" =~ ^[0-9]+$ ]] || ((v < 17 || v > 22)); then stop "Java 17 to 22 is needed, and java here is ${v:-missing}. To choose another one: sudo update-alternatives --config java"; fi
}

# fetch URL SHA256 FILE: downloads a file and checks it before anything uses it
fetch() {
  curl -fL --proto '=https' --retry 3 --progress-bar -o "$3" "$1" || stop "the download failed: $1"
  echo "$2  $3" | sha256sum -c --quiet - || stop "$1 is not the file that was expected (its checksum differs)"
}

setup() {
  [[ "$(uname -m)" == x86_64 ]] || stop "the Android build tools need an x86_64 computer, and this one is $(uname -m)"
  local free; free="$(df --output=avail -BM "$HOME" | tail -n 1 | tr -dc 0-9)"
  ((free >= 3000)) || stop "about 3 GB of free disk space is needed, and $free MB is free"

  say "1 of 4  Java, Node and unzip"
  sudo apt-get update -q
  local jdk=default-jdk-headless
  if apt-cache show openjdk-17-jdk-headless >/dev/null 2>&1; then jdk=openjdk-17-jdk-headless; fi
  sudo apt-get install -y -q "$jdk" nodejs unzip curl
  need_java

  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT
  mkdir -p "$home"
  say "2 of 4  Gradle $gradle_version"
  if [[ ! -x "$gradle" ]]; then
    fetch "https://services.gradle.org/distributions/gradle-$gradle_version-bin.zip" "$gradle_sha" "$tmp/gradle.zip"
    unzip -q "$tmp/gradle.zip" -d "$home"
  fi

  say "3 of 4  Android command line tools"
  if [[ ! -x "$sdkmanager" ]]; then
    fetch "https://dl.google.com/android/repository/commandlinetools-linux-${tools_build}_latest.zip" "$tools_sha" "$tmp/tools.zip"
    unzip -q "$tmp/tools.zip" -d "$tmp"
    mkdir -p "$ANDROID_HOME/cmdline-tools"
    mv "$tmp/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest"
  fi

  say "4 of 4  Android SDK (Google asks you to accept its licenses: read them and answer y)"
  "$sdkmanager" --licenses
  "$sdkmanager" "${packages[@]}"

  mkdir -p "$keys"
  chmod 700 "$keys"
  say "Ready. Put serita-keystore-base64.txt and serita-keystore-password.txt in $keys, then run tools/build-apk.sh"
}

build() {
  [[ -x "$gradle" && -d "$ANDROID_HOME/platforms/android-34" && -d "$ANDROID_HOME/build-tools/34.0.0" ]] || stop "run this first: tools/build-apk.sh setup"
  need_java
  local key="$keys/serita-keystore-base64.txt" pass="$keys/serita-keystore-password.txt"
  for f in "$key" "$pass"; do [[ -s "$f" ]] || stop "$f is missing: the build needs the key that signed the app on your phone"; done
  chmod 700 "$keys"
  chmod 600 "$key" "$pass"
  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT
  base64 -di "$key" > "$tmp/serita.jks" || stop "$key is not base64"

  cd "$root"
  say "1 of 3  Copying the web app"
  node tools/android-assets.mjs
  say "2 of 3  Building (the first time takes some minutes: Gradle downloads the Android and Kotlin plugins)"
  SERITA_KEYSTORE="$tmp/serita.jks" SERITA_KEYSTORE_PASSWORD="$(cat "$pass")" "$gradle" --no-daemon -p shells/android assembleRelease
  say "3 of 3  Checking the signature"
  local apk=shells/android/app/build/outputs/apk/release/app-release.apk
  "$ANDROID_HOME/build-tools/34.0.0/apksigner" verify --print-certs "$apk" | grep -i 'SHA-256' || stop "the APK is not signed"
  local version; version="$(cat shells/android/app/web-version.txt)+shell.$(cat shells/android/SHELL_VERSION)"
  mkdir -p "$out"
  cp "$apk" "$out/serita-android-v$version.apk"
  say "Built $out/serita-android-v$version.apk"
}

case "${1-}" in
  setup) setup ;;
  '') build ;;
  *) sed -n '2,5s/^# \{0,1\}//p' "${BASH_SOURCE[0]}"; exit 2 ;;
esac
