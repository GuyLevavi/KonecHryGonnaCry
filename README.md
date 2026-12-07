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

```sh
npm install
npm run build
npm start            # then open http://<your-ip>:8020 on every machine
```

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

## 3D Planet prototype (experimental)

A standalone, client-only sketch of a "true 3D" mode: curves drive on a planet with no walls, the storm is a shrinking cap, and the shared camera keeps the safe zone in view. It never loads in the real game.

```sh
npm run build        # also builds the prototype
npm start            # then open http://localhost:8020/proto3d.html
```

P1 uses the arrow keys, P2 uses A / D, both keys together jump. Options in the top-right corner toggle the camera, x-ray, far-side inset, storm, jump and bots. Design notes live in the project's "Konec Hry 3D: design deep dive" doc.
