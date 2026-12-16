#!/usr/bin/env bash
# Build Konec Hry and package it for networks with no internet.
# Needs internet (npm registry) only while running this script; the outputs don't.
#
#   scripts/package-offline.sh            -> dist/konec-hry-<ver>.zip            local Node.js bundle
#                                            dist/konec-hry-openshift-<ver>.zip  OpenShift bundle (Containerfile + manifests)
#                                            dist/konec-hry-docker-<ver>.zip     Docker build folder + play-online.sh
#
#   optional                              dist/konec-hry-image-<ver>.tar.gz  container image (docker/podman save)
#
# Env: VERSION=1.0     version label (default: git describe, else package.json version)
#      SKIP_BUILD=1    reuse the existing bin/ and web/ build output
#      NODE_LINUX=...  path to an official node-v22.x-linux-x64.tar.xz: bundled as node/ (start.sh uses it)
#      NODE_WIN=...    path to an official win-x64 node.exe: bundled as node/node.exe (start.cmd uses it)
#      IMAGE_BASE=...  build the OpenShift image on this Node.js 20+ base and save it as a tarball
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

VERSION="${VERSION:-$(git describe --tags --always 2>/dev/null | sed 's/^v//' || true)}"
VERSION="${VERSION:-$(node -p "require('./package.json').version")}"
DIST="$ROOT/dist"
LOCAL="$DIST/konec-hry-$VERSION"
OCP="$DIST/konec-hry-openshift-$VERSION"
DOCKER="$DIST/konec-hry-docker-$VERSION"
echo "Packaging Konec Hry $VERSION"

if [ "${SKIP_BUILD:-0}" != 1 ]; then
  npm ci --no-audit --no-fund
  npm run build
fi
[ -f bin/curvytron.cjs ] && [ -f web/index.html ] || { echo "Build output missing (bin/curvytron.cjs, web/index.html)" >&2; exit 1; }

# --- app/: prebuilt server + client + production node_modules -----------------
rm -rf "$LOCAL" "$OCP" "$DOCKER" "$LOCAL.zip" "$OCP.zip" "$DOCKER.zip"
APP="$LOCAL/app"
mkdir -p "$APP"
cp -r bin web package.json package-lock.json LICENSE "$APP/"
[ -f config.json ] && cp config.json "$APP/config.json" || cp config.json.sample "$APP/config.json"
(cd "$APP" && npm ci --omit=dev --omit=optional --ignore-scripts --no-audit --no-fund)

# Offline and portability checks.
if [ -n "$(find "$APP/node_modules" -name '*.node' -print -quit)" ]; then
  echo "Native .node binaries found in node_modules: the bundle would not be portable" >&2; exit 1
fi
if grep -nE "googleapis|gstatic|cdn\.|unpkg|jsdelivr" "$APP/web/index.html"; then
  echo "web/index.html references an external CDN" >&2; exit 1
fi

# --- local bundle ---------------------------------------------------------------
cp deploy/local/start.sh scripts/play-online.sh "$LOCAL/"
chmod +x "$LOCAL/start.sh" "$LOCAL/play-online.sh"
# Windows files get CRLF line endings.
for f in start.cmd README.txt; do sed 's/\r$//; s/$/\r/' "deploy/local/$f" > "$LOCAL/$f"; done

# Bundled Node.js, so the host needs nothing installed.
if [ -n "${NODE_LINUX:-}" ]; then
  mkdir -p "$LOCAL/node"
  tar -xJf "$NODE_LINUX" -C "$LOCAL/node" --strip-components=1
  rm -rf "$LOCAL/node/include" "$LOCAL/node/share"
fi
if [ -n "${NODE_WIN:-}" ]; then
  mkdir -p "$LOCAL/node"
  cp "$NODE_WIN" "$LOCAL/node/node.exe"
fi

# --- OpenShift bundle -----------------------------------------------------------
mkdir -p "$OCP"
cp -r deploy/openshift/. "$OCP/"
cp -r "$APP" "$OCP/app"
chmod +x "$OCP"/scripts/*.sh

# --- Docker bundle ---------------------------------------------------------------
mkdir -p "$DOCKER"
cp deploy/docker/Dockerfile deploy/docker/.dockerignore deploy/docker/HOWTO.md scripts/play-online.sh "$DOCKER/"
cp -r "$APP" "$DOCKER/app"
chmod +x "$DOCKER/play-online.sh"

# --- container image tarball (optional) ------------------------------------------
if [ -n "${IMAGE_BASE:-}" ]; then
  ENGINE="$(command -v podman || command -v docker)"
  "$ENGINE" build --build-arg BASE_IMAGE="$IMAGE_BASE" -f "$OCP/Containerfile" -t "localhost/konec-hry:$VERSION" "$OCP"
  "$ENGINE" save "localhost/konec-hry:$VERSION" | gzip > "$DIST/konec-hry-image-$VERSION.tar.gz"
  echo "Wrote dist/konec-hry-image-$VERSION.tar.gz ($(du -h "$DIST/konec-hry-image-$VERSION.tar.gz" | cut -f1))"
fi

# --- archives -------------------------------------------------------------------
cd "$DIST"
for d in "$(basename "$LOCAL")" "$(basename "$OCP")" "$(basename "$DOCKER")"; do
  if command -v zip >/dev/null 2>&1; then
    zip -qr "$d.zip" "$d"; echo "Wrote dist/$d.zip ($(du -h "$d.zip" | cut -f1))"
  else
    tar -czf "$d.tar.gz" "$d"; echo "Wrote dist/$d.tar.gz ($(du -h "$d.tar.gz" | cut -f1))"
  fi
done
