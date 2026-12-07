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

**Experimental** (bottom of the room settings) has weird, unbalanced extras. They work with every mode and each one can be turned on or off on its own:

* Portals: one linked pair of portals stays open all round. Curves and bullets go in one and come out of the other, still heading the same way. The Portal Gun pickup drops a 15-second pair right in front of you.
* AK-47: grab the gun pickup and fire straight ahead for 4 seconds. Bullets punch holes in trails and kill any head they hit.
* Time Echoes: every 11 seconds (with a warning) each curve's timeline splits. An echo branches off and replays your last 5 seconds of steering. Its trail kills everyone, you included.
* Jump: press left and right at the same moment (within 80 ms) to hop over trails; rolling from one key to the other does not jump. You get 3 jumps per round, shown as dots under your curve.
* Superposition: grab the violet double-ring pickup and your curve splits in two. The branch steers with your keys mirrored (left turns it right) and its trail kills. If either branch crashes into a trail, a wall or a bullet, you carry on as the other one. After 7 seconds (1.5 s of flicker first) the wave function collapses onto one branch at random. Storm, hot potato and black hole deaths are never saved.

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
