#!/bin/sh
# Konec Hry: start the LAN server (Linux / macOS). Needs Node.js 20+ on PATH,
# or a node binary at ./node/bin/node. No internet needed.
set -e
cd "$(dirname "$0")/app"

NODE=node
[ -x ../node/bin/node ] && NODE=../node/bin/node
if ! command -v "$NODE" >/dev/null 2>&1; then
  echo "Node.js not found. Install Node.js 20 or newer, or put it in ./node/" >&2
  exit 1
fi

PORT="${PORT:-8020}"
export PORT
echo "Konec Hry - Gonna cry?"
echo "Players open one of these in a browser:"
if command -v hostname >/dev/null 2>&1 && hostname -I >/dev/null 2>&1; then
  for ip in $(hostname -I); do case "$ip" in *:*) ;; *) echo "  http://$ip:$PORT" ;; esac; done
elif command -v ipconfig >/dev/null 2>&1; then
  for i in en0 en1; do ip=$(ipconfig getifaddr "$i" 2>/dev/null) && echo "  http://$ip:$PORT"; done
fi
echo "  http://localhost:$PORT   (this machine)"
echo "Press Ctrl+C to stop."
exec "$NODE" bin/curvytron.cjs
