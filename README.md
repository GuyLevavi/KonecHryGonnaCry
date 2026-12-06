Konec Hry
=========

**Gonna cry?** A LAN multiplayer curve game for a room full of friends, built on [Curvytron](https://github.com/Curvytron/curvytron) (MIT). It runs fully offline: no CDNs, no external fonts.

## Game modes

Pick a mode in the room settings (gear icon). Every mode works with the map size slider and the power-up list.

| Mode | What happens |
|---|---|
| Classic | The original game: survive, score points, first to the victory score wins. |
| Battle Royale | One life, one round. The map is bigger and a storm zone shrinks in 5 phases. Outside the zone you have 2 seconds before you die. Last curve alive wins. |
| Hot Potato | A bomb jumps to a random curve. The carrier is faster and passes it on by touching another head. When the fuse runs out, the carrier explodes and clears trails around them. |
| Black Hole | A hole in the middle grows all round, bends every curve towards it and swallows trails and players. |
| Body Swap | Every 9 to 15 seconds, after a 2 second warning, all living curves swap places with each other. |

**Map size** goes from x0.5 to x3. Battle Royale adds its own x1.6 on top.

**Extended Arcade** (toggle in the Bonus section) adds six power-ups, each of which can be turned off on its own:

* Bomb: clears all trails near you.
* Hide: opponents' heads and trails become invisible for 4s.
* Cheese: opponents' trails get full of holes for 6s.
* Drunk: opponents' steering wobbles for 5s.
* Closing Walls: a temporary zone closes in on everyone.
* Bubbles: five more power-ups pop onto the map.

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
