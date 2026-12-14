Konec Hry
=========

**Gonna cry?** A LAN multiplayer curve game for a room full of friends, built on [Curvytron](https://github.com/Curvytron/curvytron) (MIT). It runs fully offline: no CDNs, no external fonts.

## The default: Achtung, die Kurve (Flash)

A new room plays a faithful clone of the smooth **Flash Achtung, die Kurve** (Curve Fever 1, 2010), not the pixelated DOS game. The numbers were read from the original game's own ActionScript (`curvefever.swf`, decompiled with JPEXS) and live in [`src/shared/model/Achtung.js`](src/shared/model/Achtung.js):

| | Achtung (Flash) | Here |
|---|---|---|
| Speed | 90 px/s | 16 units/s (1 px = 16/90 unit) |
| Turning circle | 35 px radius (2.57 rad/s) | same |
| Line width | 6 px | same |
| Holes | no hole for 100 px of line, then 1 in 100 per px (200 px apart on average), 15 px long | same; the hole length scales with the line width |
| Field | 760 x 760 px, the same for 2 to 6 players, 4 px yellow frame | same in Classic |
| Spawn | anywhere at least 70 px (two turning circles) from the walls, any direction | same |
| Trail | drawn from the first step | same (no more 3 s without a trail) |
| Scoring | every death gives +1 to every curve still alive | same, shown at once (+1 over each survivor and in the list) |
| Goal | 10 points per opponent, win by 2 (the goal moves up while someone is within a point) | same |
| Look | black field, yellow frame, yellow dot heads, Fred red, Greenlee green, Pinkney magenta, Bluebell cyan, Willem orange, Greydon grey | same, the "Achtung (Flash)" look |

Not copied: the 12 px lead-in line drawn before a round starts (the direction arrow shows where each curve heads), the 25 fps step (the server runs smooth 60 fps with the same speeds) and the Flash keyboard layout (each player picks keys). Everything Curvytron added is opt-in.

## Presets

The room settings (gear icon) start with five one-click **presets**. A preset sets the mode, look, power-ups and extras together, and you can still change anything after. Any change shows "Custom".

| Preset | What you get |
|---|---|
| Achtung (default for new rooms) | Classic, Achtung (Flash) look, no power-ups, no extras. |
| OG pixels | The same, drawn like the 1995 DOS game. |
| LAN night | Classic with Curvytron power-ups and Extended Arcade (no Bomb or Cheese), Jump and awards. |
| Party | Mode Roulette, every power-up, Jump and awards. |
| Royale night | Battle Royale, Jump (one more per storm phase) and awards. No Bomb or Cheese. |

## Game modes

Pick a mode in the room settings (gear icon). Every mode works with the map size slider and the power-up list.

| Mode | What happens |
|---|---|
| Classic | Achtung, die Kurve on its 760 px field. Every death gives +1 to every curve still alive; first to 10 points per opponent wins, by 2. |
| Battle Royale | One life, one round. The map is bigger and a storm zone shrinks in 5 phases. Outside the zone you have 2 seconds before you die. Last curve alive wins. **Fast storm:** the first shrink starts after 10 s and the storm lasts about 2 minutes (13 s and about 3 minutes with it off). **Loot in next zone:** power-ups only drop inside the next zone. **Redeploy:** die in the first 30 s and you come back once, 4 s later, on the zone edge, with 2 s of no trail. |
| Hot Potato | A bomb jumps to a random curve after 1.5 s. The carrier is faster and passes it on by touching another head (no instant tag-back for 2 s). When the fuse runs out, the carrier explodes and clears trails around them. **Bomb hunts:** the carrier is pulled towards the nearest rival, a tether shows who is hunted, the first fuse is 9 s and each blast takes 1.5 s off the next one (down to 4 s). **Blast hits bystanders:** everyone within 12 units of the explosion dies too, credited to the carrier. With both off: a flat 7 s fuse and a carrier-only blast. |
| Black Hole | A hole in the middle grows all round, bends every curve towards it and swallows trails and players. |
| Body Swap | All living curves swap places with each other after a warning. **Show swap targets:** 3 s before the swap, arrows show who takes over which body (yours is marked YOU), so you can steer the body you're leaving into a trap. A crash within 3 s of a swap is credited to the body's last owner ("set up by"). **Swaps speed up:** the first swap comes after 12 s, then each one 1.5 s sooner, down to every 5 s. With both off: every 9 to 15 s with a 2 s warning and no preview. |
| Roulette | Every round plays Classic, Hot Potato, Black Hole or Body Swap at random (never the same twice in a row), with a big title card. |

Each mode's extra rules are switches under the mode picker in the room settings, all on by default. Hover one to see what it does. The other modes keep Curvytron's map that grows with the number of players.

**Map size** goes from x0.5 to x3, and starts at x1 (Achtung's field in Classic). Battle Royale adds its own x1.6 on top.

**Hole size** scales the holes. The default x1 is exactly Achtung's. All the way left turns holes off, all the way right is x1.9. Holes always scale with the line width, so a thick line (Big) leaves longer holes and a thin one (Small) shorter ones.

**Look** has three choices: **Achtung (Flash)** (default), **OG pixels** (the 1995 DOS game: chunky pixels, square heads, monospace scoreboard) and **Curvytron** (grey field, coloured heads, explosions). It only changes the look, so it works with every mode.

**Colors** are a fixed list of 17 named colors. The first six are the original Achtung players with the Flash game's colors: Fred, Greenlee, Pinkney, Bluebell, Willem and Greydon. Two players in a room can't have the same color, and a new player gets the free color that stands out most from the ones already taken.

**Power-ups** (Bonus section) are off in the Achtung preset. Turn them on one by one, or pick a preset. **Extended Arcade** adds five more: Bomb, Hide, Cheese, Closing Walls and Bubbles.

**Extras** (not in the original, both off by default):

* Jump: press left and right at the same moment (within 80 ms) to hop over trails; rolling from one key to the other does not jump. 1 jump per round, and one more at every storm phase in Battle Royale. Everyone sees every curve's jumps left, as dots under each curve and next to each name.
* Awards: titles on the results screen (Butcher, Cockroach, Kamikaze, Hoarder, Wall Hugger).

## Running it

On Linux with Nix (flakes on), in a clone: `nix run .` to play, `nix build` (runs every test while building), `nix develop` for a dev shell. See [doc/linux.md](doc/linux.md) for Nix and plain Node, LAN play and testing.

From source (needs internet for `npm install`):

```sh
npm install
npm run build
npm start            # then open http://<your-ip>:8020 on every machine
```

Set `PORT=9000` to use another port (it overrides `config.json`).

## Offline / airgapped packages

`scripts/package-offline.sh` builds the game and writes the zips to `dist/`. You need internet only while it runs. The outputs don't need it at all. Set `NODE_LINUX` / `NODE_WIN` to official Node.js downloads to bundle Node in the zip, and `IMAGE_BASE` to also save the container image.

| Package | What it is | How to run |
|---|---|---|
| `konec-hry-<ver>.zip` | Prebuilt game with production `node_modules`, plus `start.sh` / `start.cmd` | Node.js 20+ on the host, then `./start.sh` or double-click `start.cmd`. See [deploy/local/README.txt](deploy/local/README.txt). |
| `konec-hry-openshift-<ver>.zip` | The same prebuilt game, plus a Containerfile (`BASE_IMAGE` arg for your internal Quay's Node image), kustomize manifests, an OpenShift Template and build scripts | `podman build` / in-cluster build, then `oc apply -k manifests/` or `oc process -f template.yaml ... \| oc apply -f -`. See [deploy/openshift/README.md](deploy/openshift/README.md). |
| `konec-hry-image-<ver>.tar.gz` | The OpenShift container image, ready to `podman load` (built with `IMAGE_BASE=node:22-slim`) | `deploy/openshift/scripts/push-image.sh` pushes it to the cluster registry. See [deploy/openshift/README.md](deploy/openshift/README.md). |

## Tests and bots

* `npm test` runs the rule tests: the Achtung rules (`scripts/test-achtung.js`) and every mode, power-up, preset and extra (46 tests).
* `npm run simulate -- royale 8 1` plays headless bot matches with the real server code. Arguments: `[mode] [players] [rounds] [--arcade] [--map=-1..1] [--quiet]`.

---

## Original Curvytron docs

## Installation

* [Get your local Curvytron server in 1 minute!](doc/installation.md)

---

## Wanna help?

* [See how you can make the game better](doc/contribution.md)
* [Setup you development environment](doc/dev.md)

---

## We need to go deeper

* [Configuration reference](doc/configuration.md)
* [Setup Nginx proxy](doc/nginx-proxy.md)
