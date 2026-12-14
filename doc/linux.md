# Run and test Konec Hry on a Linux laptop

Two ways: with Nix (nothing else to install), or with plain Node.js 22+.
Either way the game is at **http://localhost:8020**, and other machines on
the LAN use `http://<laptop-ip>:8020`.

## A. With Nix (flakes)

Turn on flakes once if you haven't:
`echo "experimental-features = nix-command flakes" >> ~/.config/nix/nix.conf`

```sh
git clone https://github.com/GuyLevavi/KonecHryGonnaCry && cd KonecHryGonnaCry
nix run .                 # builds, runs all 46 tests, starts the server on :8020
PORT=9000 nix run .       # another port
nix build                 # just build; the server is ./result/bin/konec-hry
nix develop               # shell with Node 22, make and zip for hacking
```

`nix build` runs `npm test` as its check phase, so a green build means the
rules tests passed. The flake pins nixpkgs 25.11 through `flake.lock`.

If you change `package-lock.json`, the `npmDepsHash` in `flake.nix` goes
stale. Nix then prints the right hash ("got: sha256-..."): paste it in.

## B. Plain Node.js (22 or newer)

```sh
node -v                   # needs v22+ (v20 runs a prebuilt zip, but the build wants 22)
npm ci
npm run build
npm test                  # 46 rule tests: Achtung rules, modes, power-ups, presets, extras
npm start                 # http://localhost:8020
```

Hacking: `make dev` rebuilds client, server and CSS on save and restarts the
server.

## C. The prebuilt zip (no build at all)

Unzip `konec-hry-<version>.zip`, then `./start.sh` (Node 20+ on PATH). It
prints the LAN addresses to share.

## Testing on your own

* **Rule tests:** `npm test`.
* **Bot matches:** `npm run simulate -- royale 8 1`, or
  `npm run simulate -- roulette 6 10 --arcade`. They run the real server code
  with simple bots.
* **By hand on one laptop:** open the room, click the gear, pick a preset, add
  a local player ("Add a local player") and give each player their own two
  keys. Press both keys together to Jump while alive, or to drop a revenge
  wall once you're dead.
* **Several "machines":** open a second browser window (or a phone on the
  same Wi-Fi) at `http://<laptop-ip>:8020`.

## Firewall

If other machines can't connect, allow TCP 8020:
`sudo ufw allow 8020/tcp` (Ubuntu) or
`sudo firewall-cmd --add-port=8020/tcp` (Fedora).

## Airgapped (no internet at all)

The 1.3 release files are made for this. Pick one:

* **Prebuilt zip, nothing to install.** `konec-hry-1.3.zip` carries Node.js
  22 for Linux x64 and Windows x64 in `node/`. Unzip, then `./start.sh` (or
  `start.cmd` on Windows).
* **Nix, offline.** `nix run .` needs the internet (it fetches nixpkgs and the
  npm packages). Import the prebuilt Nix closure instead (x86_64-linux):

  ```sh
  xz -dc konec-hry-1.3-nix-x86_64-linux.closure.xz | sudo nix-store --import
  nix profile install /nix/store/rx36l4jzs0wy108bdfzas5wlv6q2l8la-konec-hry-1.3.0   # or run its bin/konec-hry directly
  konec-hry                       # http://localhost:8020
  ```

  On a multi-user Nix install, `nix-store --import` needs root (or a
  trusted user).
* **Build from source, offline.** The source zip carries an npm cache:

  ```sh
  npm ci --offline --cache ./npm-cache
  npm run build && npm test && npm start
  ```

* **OpenShift.** See `deploy/openshift/README.md` in the OpenShift zip.
