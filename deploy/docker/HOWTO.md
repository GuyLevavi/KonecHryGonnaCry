# Konec Hry in Docker

This folder is the Docker build context: `Dockerfile` and `app/` (the prebuilt
game with its production `node_modules`). The build downloads nothing from npm.
It only needs a Node.js 20+ base image (default `node:22-slim`).

## Play online with friends (phones too): one command

```sh
./play-online.sh
```

It builds the image once, runs the game, and prints an https link through a free
Cloudflare quick tunnel (it fetches `cloudflared` once if you don't have it).
Send the link to your friends. On a phone, open it, then Safari's Share > Add to
Home Screen (iPhone) or Chrome's Install app (Android). Ctrl+C stops it.
`./play-online.sh --tailscale` uses Tailscale Funnel instead. More in
`doc/online.md` in the source.

## Build and run by hand

```sh
docker build --build-arg BASE_IMAGE=<your node image, e.g. node:22-slim> -t konec-hry:latest .
docker run --rm -p 8020:8020 konec-hry:latest      # then open http://localhost:8020
```

`podman build` takes the same arguments.

## Upgrade on OpenShift

Tag and push the new image next to the old one, then change only the image:

```sh
docker tag konec-hry:latest <registry>/konec-hry/konec-hry:<version>
docker push <registry>/konec-hry/konec-hry:<version>
oc set image deployment/konec-hry konec-hry=<registry>/konec-hry/konec-hry:<version>
oc rollout status deployment/konec-hry
```

`oc rollout undo deployment/konec-hry` goes back. The rollout ends running
games: players reload the page. Phones only install the game over https, so use
an https Route (edge TLS) for that.
