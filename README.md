Konec Hry
=========

**Gonna cry?** A LAN multiplayer curve game for a room full of friends, built on [Curvytron](https://github.com/Curvytron/curvytron) (MIT). It runs fully offline: no CDNs, no external fonts.

## Presets

The room settings (gear icon) start with four one-click **presets**. A preset sets the mode, look, power-ups and extras together, and you can still change anything after. Any change shows "Custom".

| Preset | What you get |
|---|---|
| LAN night (default for new rooms) | Classic, Extended Arcade without Bomb and Cheese, Jump as the one escape, revenge riders, underdog shield, awards, airdrops. |
| OG night | OG look, Classic, no power-ups, no extras. |
| Party | Mode Roulette, Extended Arcade, Jump and Portals, revenge riders, kill credit, awards. |
| Royale night | Battle Royale, Jump (one back per storm phase), a rare AK-47 that only cuts trails, airdrops, revenge riders, awards. No Bomb or Cheese. |

The curated presets follow the gameplay review's rule: at most two new ways to escape a trap per preset, so the squeeze stays tense.

## Game modes

Pick a mode in the room settings (gear icon). Every mode works with the map size slider and the power-up list.

| Mode | What happens |
|---|---|
| Classic | The original game: survive, score points, first to the victory score wins. |
| Battle Royale | One life, one round. The map is bigger and a storm zone shrinks in 5 phases. Outside the zone you have 2 seconds before you die. Last curve alive wins. **Fast storm:** the first shrink starts after 10 s and the storm lasts about 2 minutes (13 s and about 3 minutes with it off). **Loot in next zone:** power-ups only drop inside the next zone. **Redeploy:** die in the first 30 s and you come back once, 4 s later, on the zone edge, with 2 s of no trail. |
| Hot Potato | A bomb jumps to a random curve after 1.5 s. The carrier is faster and passes it on by touching another head (no instant tag-back for 2 s). When the fuse runs out, the carrier explodes and clears trails around them. **Bomb hunts:** the carrier is pulled towards the nearest rival, a tether shows who is hunted, the first fuse is 9 s and each blast takes 1.5 s off the next one (down to 4 s). **Blast hits bystanders:** everyone within 12 units of the explosion dies too, credited to the carrier. With both off: a flat 7 s fuse and a carrier-only blast. |
| Black Hole | A hole in the middle grows all round, bends every curve towards it and swallows trails and players. |
| Body Swap | All living curves swap places with each other after a warning. **Show swap targets:** 3 s before the swap, arrows show who takes over which body (yours is marked YOU), so you can steer the body you're leaving into a trap. A crash within 3 s of a swap is credited to the body's last owner ("set up by"). **Swaps speed up:** the first swap comes after 12 s, then each one 1.5 s sooner, down to every 5 s. With both off: every 9 to 15 s with a 2 s warning and no preview. |
| Loop Royale | Every round is three 20 second loops of the same map. When a loop ends, the board is wiped and everyone comes back at a new spawn, while your past selves (numbered 1 and 2) replay exactly what you did and draw their old trails. A past self dies if it runs into a trail from a later loop or a live curve: a paradox. At the end of loop 3 you score 1 point per self still alive (up to 3) plus 1 per kill, live or past. A loop ends early when only one player has anything left alive. |
| Roulette | Every round plays Classic, Hot Potato, Black Hole or Body Swap at random (never the same twice in a row), with a big title card. |

Each mode's extra rules are switches under the mode picker in the room settings, all on by default. Hover one to see what it does.

**Map size** goes from x0.5 to x3, and starts at x1.2. Battle Royale adds its own x1.6 on top.

**Hole size** sets how big the gaps in the trails are. The default is x0.7 of the old Curvytron holes, so they are harder to slip through. All the way left turns holes off, all the way right is x1.6.

**OG mode** (Look section) makes the game look like the 1995 Achtung, die Kurve: a black arena with a yellow frame, chunky low-res trails, yellow square heads, no explosions and a monospace scoreboard in the player colors. It only changes the look, so it works with every mode.

**Colors** are a fixed list of 17 named colors. The first six are the original Achtung players with their original colors: Fred, Greenlee, Pinkney, Bluebell, Willem and Greydon. Then come Cyanide, Lemmy, Navy Seal, Lavendork, Whitney, Brownie, Salmonella, Goldie Hawn, Minty Python, Limey and Purplexed. They were picked to be as different from each other as possible on a dark background. Two players in a room can't have the same color, and a new player gets the free color that stands out most from the ones already taken.

**Extended Arcade** (toggle in the Bonus section) adds six power-ups, each of which can be turned off on its own:

* Bomb: clears all trails near you.
* Hide: for 4s, opponents' fresh trail fades out right behind their heads. It is still deadly, and it fades back in about 2s later (or when Hide ends).
* Cheese (chaos): punches 8 to 30 holes, big enough to drive through, all over your opponents' trails. They can escape through them too.
* Drunk: for 5s, opponents' steering reacts about 0.3s late and they sway slowly from side to side.
* Closing Walls: a temporary zone closes in on everyone.
* Bubbles: five more power-ups pop onto the map.

**Party extras** keep everyone in the game. Each one is a toggle and works with every mode:

* Revenge riders: when you die, you ride the arena edge with your turn keys. Press both keys together to drop a short wall pointing inward (one at a time, every 7 seconds, it grows in over 0.6 s so people can react). A kill on your wall scores you a point. This is the answer to waiting 3 minutes after dying first in Battle Royale.
* Underdog shield: from the second round, the last-place player (bottom third with 6 or more) starts with a ring that absorbs one crash into a trail.
* Kill credit: +1 point to whoever's trail, wall or bullet killed you. Your own trail gives nothing.
* Awards: titles on the results screen (Butcher, Cockroach, Kamikaze, Hoarder, Avenger, Wall Hugger).
* Airdrops: at each storm phase (Battle Royale, Closing Walls) a target appears in the next safe zone, and 3 s later a Master power-up (or the AK-47, if it's on) lands there.
* Slipstream: driving close along any trail speeds you up to +30%.

**Experimental** has weird, unbalanced extras, again each one a toggle:

* Portals: one linked pair of portals stays open all round. Curves and bullets go in one and come out of the other, still heading the same way. The Portal Gun pickup drops a 15-second pair 18 units in front of you; it shows up 1 second before it works. Portals that end up outside the storm close (the fixed pair reopens inside).
* AK-47: a rare gun pickup. Fire straight ahead for 4 seconds. Bullets punch holes in trails.
* Lethal bullets: with AK-47, bullets also kill heads and credit the shooter.
* Time Echoes: every 11 seconds (with a warning) each curve's timeline splits. An echo branches off and replays your last 5 seconds of steering. Its trail is drawn lighter, uses the room's hole size, and kills everyone, you included. The first split comes at 8 s on maps x1.2 and up, 12 s on smaller ones.
* Jump: press left and right at the same moment (within 80 ms) to hop over trails; rolling from one key to the other does not jump. You get 3 jumps per round, shown as dots under your curve, and one more at every storm phase in Battle Royale.
* Superposition: grab the violet double-ring pickup and your curve splits in two. The branch steers with your keys mirrored (left turns it right) and its trail kills. If either branch crashes into a trail, a wall or a bullet, you carry on as the other one. After 7 seconds (1.5 s of flicker first) the wave function collapses onto one branch at random. Storm, hot potato and black hole deaths are never saved.

Experiment pickups follow the **Bonus quantity** slider like power-ups do. With OG mode on, pickups, portals, walls and shields are drawn flat and square, and deaths get a small yellow square flash instead of an explosion.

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

* `npm test` runs the rule tests for every mode, power-up, preset and extra (78 tests).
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

## Planet (3D world)

Turn on **Planet (3D)** under World in the room settings (off by default). The game is then played on a 3D globe with the same area as the flat map:

* No walls: a straight line goes all the way round and comes back to you, roughly every 12 to 15 seconds.
* Every mode works except Loop Royale, which always plays flat. Battle Royale's storm is a shrinking cap, Black Hole sits on the north pole, Body Swap and Hot Potato work as usual.
* The mode rules work on a planet too: the bomb hunts along the surface, redeploys land inside the storm cap facing its centre, and the fast storm and loot rules apply. The Body Swap arrows aren't drawn on the globe yet; set-up kills still count.
* All power-ups work except Borderless (there are no borders). Closing Walls closes a cap around a random point.
* Extras that work on a planet: Jump, Underdog shield, Kill credit and Awards. The others (Superposition included) are greyed out and switched off while Planet is on.
* The camera keeps the whole globe in view and turns towards the local players, the safe zone and the black hole. Buttons under the view toggle **X-ray** (faint trails on the far side), **Far side** (a small view of the back of the globe) and, with one local player, **Follow me**.
* It needs WebGL. Without it the room shows a message instead of the game.

`npm run simulate -- royale 8 1 --planet` runs bot matches on a planet, and `node scripts/test-planet.js` checks the planet rules.

## 3D Planet prototype (standalone sketch)

A standalone, client-only sketch of a "true 3D" mode: curves drive on a planet with no walls, the storm is a shrinking cap, and the shared camera keeps the safe zone in view. It never loads in the real game.

```sh
npm run build        # also builds the prototype
npm start            # then open http://localhost:8020/proto3d.html
```

P1 uses the arrow keys, P2 uses A / D, both keys together jump. Options in the top-right corner toggle the camera, x-ray, far-side inset, storm, jump and bots. Design notes live in the project's "Konec Hry 3D: design deep dive" doc.
