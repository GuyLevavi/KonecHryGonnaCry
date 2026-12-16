Konec Hry - Gonna cry?  (offline LAN bundle)
============================================

Everything the server needs is in app/ (prebuilt client, server and
production node_modules). Nothing here touches the internet.

Requirements
  Nothing, if this bundle has a node/ folder: it carries Node.js 22 for
  Linux x64 (node/bin/node) and Windows x64 (node/node.exe), and the start
  scripts use it. Otherwise Node.js 20 or newer on the host, installed or
  dropped next to this file:
    Windows:      node\node.exe
    Linux/macOS:  node/bin/node     (an extracted nodejs tarball renamed to "node")

Start
  Windows:      double-click start.cmd
  Linux/macOS:  ./start.sh
  Manually:     cd app && node bin/curvytron.cjs

  The script prints the LAN addresses. Every player opens
  http://<host-ip>:8020 in a browser, creates or joins a room and picks a
  mode with the gear icon. Several keyboards on one PC: use
  "Add a local player" in the room.

Port
  Default 8020. Change it with the PORT environment variable
  (PORT=9000 ./start.sh   or   set PORT=9000 && start.cmd),
  or edit app/config.json.

Firewall
  Windows: allow inbound TCP 8020 (start.cmd prints the netsh command).
  Linux:   e.g. firewall-cmd --add-port=8020/tcp

Online with friends, and on phones (Linux / macOS)
  ./play-online.sh   starts the game and prints an https link anyone can
  open, through a free Cloudflare quick tunnel (needs internet; it fetches
  cloudflared once). Phones steer by holding the left or right half of the
  screen, and can install the game: Safari > Share > Add to Home Screen
  (iPhone), or Chrome > Install app (Android). Ctrl+C stops it.
