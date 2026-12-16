# Play online with friends, on phones too

Konec Hry runs in the browser, so there is nothing to port: iPhones, Android
phones, tablets and computers all play in the same room. You need two things:
the game running somewhere, and a link your friends can open.

## 1. One command: `play-online.sh`

On the machine that runs the game (Linux or macOS):

```sh
./scripts/play-online.sh            # in the source tree, after npm run build
./play-online.sh                    # in the Docker bundle (konec-hry-docker-<ver>.zip)
```

It starts the game if it isn't running yet (in Docker next to the Dockerfile,
otherwise with Node), opens a free [Cloudflare quick tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/do-more-with-tunnels/trycloudflare/)
and prints the link:

```
  Konec Hry is online. Send this link to your friends:

      https://some-random-words.trycloudflare.com
```

- No Cloudflare account, no router or firewall changes, https included (which
  phones need to install the game).
- It downloads `cloudflared` once into `~/.cache/konec-hry/` if you don't have it
  (on macOS: `brew install cloudflared`).
- The link changes every time. Anyone who has it can join, so share it in your
  group chat, not in public. Ctrl+C closes it and stops the game it started.
- With `qrencode` installed it also prints a QR code to scan with a phone.

### With Tailscale instead

If you already use [Tailscale](https://tailscale.com/download), Funnel gives a
link that stays the same between runs:

```sh
./scripts/play-online.sh --tailscale
```

Turn on Funnel for your tailnet once (the `tailscale funnel` command tells you
how the first time). Friends don't need Tailscale.

### A server that stays up

For a link that works without your computer on, run the Docker image on any
small host that takes a container and gives it https (Fly.io, Render, Railway,
a VPS behind Caddy...). The game listens on port 8020 and needs WebSockets,
which all of these support. [nginx-proxy.md](nginx-proxy.md) has an nginx setup.

Pick a server close to your friends: every turn goes to the server and back, so
a far away one adds lag.

## 2. On the phone

1. Open the link.
2. Install it, for a full-screen game with its own icon:
   - **iPhone / iPad**: in Safari, Share, then **Add to Home Screen**.
   - **Android**: in Chrome, the menu, then **Install app** (or **Add to Home screen**).
3. Open Konec Hry from the Home Screen, pick a name and join the room.

Touch controls turn on by themselves on phones and tablets:

- **Hold the left half** of the screen to turn left, **the right half** to turn right.
- The finger that went down last steers, like the last key pressed on a keyboard.
- **Both halves at the same moment** jump, when Jump is on.
- Upright, the field is on top and the scores under it. On its side, the scores
  are on the right.

"Use a keyboard instead" in the room switches back (for a tablet with a
keyboard, say); the choice is remembered on that device.

Turn the sound on with the speaker icon if you hear nothing: phones only play
sound after a tap.
