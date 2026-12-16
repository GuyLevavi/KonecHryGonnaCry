#!/bin/sh
# Konec Hry: put the game online for friends, with one https link that works on
# phones (iPhone and Android) and computers. No account, no router setup.
#
#   ./play-online.sh               start the game here and open a Cloudflare quick tunnel
#   ./play-online.sh --tailscale   share it with Tailscale Funnel instead (needs Tailscale)
#
# It starts the game if nothing answers on port $PORT yet (default 8020):
#   - next to a Dockerfile (the Docker bundle): builds the image once and runs it in Docker
#   - in the source tree or the prebuilt zip: runs node bin/curvytron.cjs
# Ctrl+C stops the link and the game it started. The link changes every run.
set -eu

PORT="${PORT:-8020}"
IMAGE="${IMAGE:-konec-hry:latest}"
HERE="$(cd "$(dirname "$0")" && pwd)"
MODE=cloudflare
[ "${1:-}" = "--tailscale" ] && MODE=tailscale

STARTED_PID=""
STARTED_CONTAINER=""
TUNNEL_PID=""
LOG="$(mktemp)"

cleanup() {
  [ -n "$TUNNEL_PID" ] && kill "$TUNNEL_PID" 2>/dev/null || true
  [ -n "$STARTED_PID" ] && kill "$STARTED_PID" 2>/dev/null || true
  [ -n "$STARTED_CONTAINER" ] && docker stop "$STARTED_CONTAINER" >/dev/null 2>&1 || true
  [ "$MODE" = tailscale ] && tailscale funnel --https=443 off >/dev/null 2>&1 || true
  rm -f "$LOG"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

up() { curl -fsS -o /dev/null "http://localhost:$PORT/" 2>/dev/null; }

need() { command -v "$1" >/dev/null 2>&1; }

need curl || { echo "curl is needed." >&2; exit 1; }

# 1. The game
if up; then
  echo "Konec Hry is already running on port $PORT."
else
  APP=""
  for dir in "$HERE/.." "$HERE/app" "$HERE"; do
    if [ -f "$dir/bin/curvytron.cjs" ]; then APP="$(cd "$dir" && pwd)"; break; fi
  done

  if [ -f "$HERE/Dockerfile" ] && need docker && docker info >/dev/null 2>&1; then
    if ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
      echo "Building the $IMAGE image (once)..."
      docker build -q -t "$IMAGE" "$HERE" >/dev/null
    fi
    STARTED_CONTAINER="konec-hry-online-$$"
    docker run -d --rm --name "$STARTED_CONTAINER" -p "127.0.0.1:$PORT:8020" "$IMAGE" >/dev/null
  elif [ -n "$APP" ]; then
    NODE=node
    for n in "$APP/../node/bin/node" "$HERE/node/bin/node"; do if [ -x "$n" ]; then NODE="$n"; fi; done
    need "$NODE" || { echo "Node.js 20+ is needed to run the game (or Docker, next to the Dockerfile)." >&2; exit 1; }
    (cd "$APP" && PORT="$PORT" exec "$NODE" bin/curvytron.cjs) >/dev/null 2>&1 &
    STARTED_PID=$!
  else
    echo "No game found here. Build it first (npm run build), or start it yourself on port $PORT." >&2
    exit 1
  fi

  printf "Starting the game"
  i=0
  until up; do
    i=$((i + 1)); [ $i -gt 60 ] && { echo; echo "The game did not start on port $PORT." >&2; exit 1; }
    printf "."; sleep 1
  done
  echo " ok"
fi

banner() {
  echo
  echo "=================================================================="
  echo "  Konec Hry is online. Send this link to your friends:"
  echo
  echo "      $1"
  echo
  echo "  Phones: open it, then Share > Add to Home Screen (iPhone, Safari)"
  echo "  or menu > Install app (Android, Chrome) for a full-screen app."
  echo "  Anyone with the link can join. Ctrl+C stops it."
  echo "=================================================================="
  echo
  if need qrencode; then qrencode -t ANSIUTF8 "$1"; fi
}

# 2. The link
if [ "$MODE" = tailscale ]; then
  need tailscale || { echo "Tailscale is not installed: https://tailscale.com/download" >&2; exit 1; }
  tailscale funnel --bg --https=443 "http://localhost:$PORT" >/dev/null
  NAME="$(tailscale status --json | sed -n 's/.*"DNSName": *"\([^"]*\)\.".*/\1/p' | head -n 1)"
  banner "https://$NAME/"
  while up; do sleep 5; done
  echo "The game stopped." >&2
  exit 1
fi

CLOUDFLARED=""
if need cloudflared; then
  CLOUDFLARED=cloudflared
else
  CACHE="${XDG_CACHE_HOME:-$HOME/.cache}/konec-hry"
  case "$(uname -s)-$(uname -m)" in
    Linux-x86_64)          ASSET=cloudflared-linux-amd64 ;;
    Linux-aarch64|Linux-arm64) ASSET=cloudflared-linux-arm64 ;;
    Linux-armv7l)          ASSET=cloudflared-linux-arm ;;
    *) ASSET="" ;;
  esac
  if [ -x "$CACHE/cloudflared" ]; then
    CLOUDFLARED="$CACHE/cloudflared"
  elif [ -n "$ASSET" ]; then
    echo "Downloading cloudflared (once) from github.com/cloudflare/cloudflared..."
    mkdir -p "$CACHE"
    curl -fsSL -o "$CACHE/cloudflared" "https://github.com/cloudflare/cloudflared/releases/latest/download/$ASSET"
    chmod +x "$CACHE/cloudflared"
    CLOUDFLARED="$CACHE/cloudflared"
  elif need docker; then
    CLOUDFLARED=docker
  else
    echo "Install cloudflared first (macOS: brew install cloudflared), then run this again." >&2
    exit 1
  fi
fi

echo "Opening the link..."
if [ "$CLOUDFLARED" = docker ]; then
  docker run --rm --network host cloudflare/cloudflared:latest tunnel --no-autoupdate --url "http://localhost:$PORT" >"$LOG" 2>&1 &
else
  "$CLOUDFLARED" tunnel --no-autoupdate --url "http://localhost:$PORT" >"$LOG" 2>&1 &
fi
TUNNEL_PID=$!

URL=""
i=0
while [ -z "$URL" ]; do
  i=$((i + 1))
  if [ $i -gt 60 ] || ! kill -0 "$TUNNEL_PID" 2>/dev/null; then
    echo "The tunnel did not open. Its log:" >&2; cat "$LOG" >&2; exit 1
  fi
  sleep 1
  URL="$(grep -o 'https://[a-z0-9]*-[a-z0-9-]*\.trycloudflare\.com' "$LOG" | grep -v '//api\.' | head -n 1 || true)"
done

banner "$URL"
wait "$TUNNEL_PID"
