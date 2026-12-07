Konec Hry
=========

**Gonna cry?** A LAN multiplayer curve game for a room full of friends, built on [Curvytron](https://github.com/Curvytron/curvytron) (MIT). It runs fully offline: no CDNs, no external fonts.

## Game modes

Pick a mode in the room settings (gear icon). Every mode works with the map size slider and the power-up list.

| Mode | What happens |
|---|---|
| Classic | The original game: survive, score points, first to the victory score wins. |
| Battle Royale | One life, one round. The map is bigger and a storm zone shrinks in 5 phases. Outside the zone you have 2 seconds before you die. Last curve alive wins. |
| Hot Potato | A bomb jumps to a random curve after 1.5s, with a 7s fuse. The carrier is faster and passes it on by touching another head. When the fuse runs out, the carrier explodes and clears trails around them. |
| Black Hole | A hole in the middle grows all round, bends every curve towards it and swallows trails and players. |
| Body Swap | Every 9 to 15 seconds, after a 2 second warning, all living curves swap places with each other. |

**Map size** goes from x0.5 to x3, and starts at x1.2. Battle Royale adds its own x1.6 on top.

**Hole size** sets how big the gaps in the trails are. The default is x0.7 of the old Curvytron holes, so they are harder to slip through. All the way left turns holes off, all the way right is x1.6.

**OG mode** (Look section) makes the game look like the 1995 Achtung, die Kurve: a black arena with a yellow frame, chunky low-res trails, yellow square heads, no explosions and a monospace scoreboard in the player colors. It only changes the look, so it works with every mode.

**Colors** are a fixed list of 17 named colors. The first six are the original Achtung players with their original colors: Fred, Greenlee, Pinkney, Bluebell, Willem and Greydon. Then come Cyanide, Lemmy, Navy Seal, Lavendork, Whitney, Brownie, Salmonella, Goldie Hawn, Minty Python, Limey and Purplexed. They were picked to be as different from each other as possible on a dark background. Two players in a room can't have the same color, and a new player gets the free color that stands out most from the ones already taken.

**Extended Arcade** (toggle in the Bonus section) adds six power-ups, each of which can be turned off on its own:

* Bomb: clears all trails near you.
* Hide: for 4s, opponents' fresh trail fades out right behind their heads. It is still deadly, and it fades back in about 2s later (or when Hide ends).
* Cheese: punches 8 to 30 holes, big enough to drive through, all over your opponents' trails.
* Drunk: for 5s, opponents' steering reacts about 0.3s late and they sway slowly from side to side.
* Closing Walls: a temporary zone closes in on everyone.
* Bubbles: five more power-ups pop onto the map.

**Experimental** (bottom of the room settings) has weird, unbalanced extras. They work with every mode and each one can be turned on or off on its own:

* Portals: one linked pair of portals stays open all round. Curves and bullets go in one and come out of the other, still heading the same way. The Portal Gun pickup drops a 15-second pair right in front of you.
* AK-47: grab the gun pickup and fire straight ahead for 4 seconds. Bullets punch holes in trails and kill any head they hit.
* Time Echoes: every 11 seconds (with a warning) each curve's timeline splits. An echo branches off and replays your last 5 seconds of steering. Its trail kills everyone, you included.
* Jump: press left and right at the same moment (within 80 ms) to hop over trails; rolling from one key to the other does not jump. You get 3 jumps per round, shown as dots under your curve.

## Running it

From source (needs internet for `npm install`):

```sh
npm install
npm run build
npm start            # then open http://<your-ip>:8020 on every machine
```

Set `PORT=9000` to use another port (it overrides `config.json`).

## Offline / airgapped packages

`scripts/package-offline.sh` builds the game and writes two zips to `dist/`. You need internet only while it runs. The zips don't need it at all.

| Package | What it is | How to run |
|---|---|---|
| `konec-hry-<ver>.zip` | Prebuilt game with production `node_modules`, plus `start.sh` / `start.cmd` | Node.js 20+ on the host, then `./start.sh` or double-click `start.cmd`. See [deploy/local/README.txt](deploy/local/README.txt). |
| `konec-hry-openshift-<ver>.zip` | The same prebuilt game, plus a Containerfile (`BASE_IMAGE` arg for your internal Quay's Node image), kustomize manifests, an OpenShift Template and build scripts | `podman build` / in-cluster build, then `oc apply -k manifests/` or `oc process -f template.yaml ... \| oc apply -f -`. See [deploy/openshift/README.md](deploy/openshift/README.md). |

## Tests and bots

* `npm test` runs the rule tests for every mode and power-up.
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
