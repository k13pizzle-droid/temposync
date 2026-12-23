#!/usr/bin/env bash
# Setup script for the Claude Code on the web environment for this repo.
# Paste the body into claude.ai/code -> environment -> Setup script. It is not
# run from the repo automatically. Installs the latest Swift release on Ubuntu
# from the signed tarball at swift.org and checks the signature before unpacking.
#
# Tested in the cloud image on 2026-12-23 (Ubuntu 24.04, Swift 6.4.4): after it,
# `swift run RoutineKitCheck` and `swift test` pass inside Packages/RoutineKit.
# The earlier swiftly-based version failed there: swiftly could not import the
# signing keys (see the --compressed note below). If this fails, the session
# still works for reading and editing.
set -euo pipefail
if command -v swift >/dev/null 2>&1; then
  echo "swift already present: $(swift --version 2>&1 | head -1)"
  exit 0
fi
SUDO=""
if [ "$(id -u)" -ne 0 ]; then SUDO="sudo"; fi
export DEBIAN_FRONTEND=noninteractive
$SUDO apt-get update -qq
$SUDO apt-get install -y -qq binutils curl git gnupg2 libc6-dev libcurl4-openssl-dev \
  libedit2 libgcc-13-dev libncurses-dev libpython3-dev libsqlite3-0 libstdc++-13-dev \
  libxml2-dev libz3-dev pkg-config python3 tzdata unzip zlib1g-dev

# The newest release, e.g. "6.4.4", and where its Ubuntu tarball lives.
. /etc/os-release
suffix=""
if [ "$(uname -m)" = "aarch64" ]; then suffix="-aarch64"; fi
releases="https://www.swift.org/api/v1/install/releases.json"
ver=$(curl -fsSL --compressed "$releases" | python3 -c 'import json,sys; print(json.load(sys.stdin)[-1]["name"])')
dir="https://download.swift.org/swift-${ver}-release/ubuntu${VERSION_ID//./}${suffix}"
file="swift-${ver}-RELEASE-ubuntu${VERSION_ID}${suffix}.tar.gz"

tmp=$(mktemp -d)
curl -fsSL -o "$tmp/$file" "$dir/swift-${ver}-RELEASE/$file"
curl -fsSL -o "$tmp/$file.sig" "$dir/swift-${ver}-RELEASE/$file.sig"
# --compressed matters: behind the cloud proxy swift.org sometimes answers gzip-encoded, and gpg
# then finds no keys in it (most likely what stopped swiftly at its own key import).
curl -fsSL --compressed https://www.swift.org/keys/all-keys.asc | gpg --import -
# Stops here (set -e) unless the tarball carries a good Swift release signature.
gpg --verify "$tmp/$file.sig" "$tmp/$file"

$SUDO mkdir -p /opt/swift
$SUDO tar -xzf "$tmp/$file" -C /opt/swift --strip-components=1
rm -rf "$tmp"
$SUDO ln -sf /opt/swift/usr/bin/swift /usr/local/bin/swift
swift --version
