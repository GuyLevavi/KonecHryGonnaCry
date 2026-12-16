#!/usr/bin/env bash
# Konec Hry on an Android phone, with Termux (https://termux.dev, from F-Droid or GitHub,
# not the old Play Store build). The phone runs the game and shares an https link.
#
# First time, in Termux (paste the whole line):
#   curl -fsSLo play-termux.sh https://raw.githubusercontent.com/GuyLevavi/KonecHryGonnaCry/claude/project-thread-jtro7n/scripts/play-termux.sh && bash play-termux.sh
# Next times:
#   ~/KonecHryGonnaCry/scripts/play-termux.sh
#
# It updates Termux (this fixes "libcrypto.so... not found" from node), installs Node.js,
# git and cloudflared, gets or updates the game, builds it, keeps the phone awake and
# starts scripts/play-online.sh, which prints the link. Ctrl+C (Termux keyboard: CTRL, then C) stops it.
#
# Env: BRANCH (default below), DIR (default ~/KonecHryGonnaCry), PORT (default 8020), SKIP_PKG=1.
set -euo pipefail

REPO="https://github.com/GuyLevavi/KonecHryGonnaCry"
BRANCH="${BRANCH:-claude/project-thread-jtro7n}"
DIR="${DIR:-$HOME/KonecHryGonnaCry}"
export PORT="${PORT:-8020}"

step() { printf '\n== %s\n' "$*"; }

if [ "${SKIP_PKG:-0}" != 1 ] && command -v pkg >/dev/null 2>&1; then
  step "1/5 Updating Termux and installing Node.js, git, cloudflared (a few minutes the first time)"
  pkg update -y
  pkg upgrade -y -o Dpkg::Options::=--force-confnew
  pkg install -y nodejs git cloudflared curl
fi

if ! node -e 'process.exit(+process.versions.node.split(".")[0] >= 20 ? 0 : 1)' 2>/dev/null; then
  echo "Node.js does not run, or is older than 20. In Termux try: pkg upgrade -y && pkg reinstall -y nodejs openssl" >&2
  node -v || true
  exit 1
fi
echo "Node.js $(node -v)"

step "2/5 Getting the game ($BRANCH)"
if [ -d "$DIR/.git" ]; then
  git -C "$DIR" fetch --depth 1 origin "$BRANCH"
  git -C "$DIR" checkout -q -B "$BRANCH" FETCH_HEAD
else
  git clone -q --depth 1 --branch "$BRANCH" "$REPO" "$DIR"
fi
cd "$DIR"
git log -1 --format='   %h %s'

step "3/5 Installing (once per update)"
STAMP="node_modules/.konec-lock"
if [ ! -f "$STAMP" ] || ! cmp -s package-lock.json "$STAMP"; then
  npm ci --no-audit --no-fund --loglevel=error
  cp package-lock.json "$STAMP"
fi

step "4/5 Building"
npm run build --silent >/dev/null
[ -f bin/curvytron.cjs ] && [ -f web/index.html ] || { echo "The build failed." >&2; exit 1; }

step "5/5 Going online"
if command -v termux-wake-lock >/dev/null 2>&1; then
  termux-wake-lock || true
  trap 'termux-wake-unlock 2>/dev/null || true' EXIT
fi
echo "Keep Termux open in the background. Play from Chrome on this phone with the link below too."
./scripts/play-online.sh "$@"
