# Konec Hry on OpenShift (airgapped)

This folder runs Konec Hry as a single pod behind a Route on a disconnected
OpenShift cluster. The image is built from the **prebuilt** bundle, so the
build needs no npm registry and no internet. All it needs is a Node.js base
image that your internal Quay already mirrors.

## 0. Get the bundle

On a machine with internet (once), in the repo:

```sh
scripts/package-offline.sh          # -> dist/konec-hry-openshift-<ver>.zip
```

Carry the zip into the airgap and unzip it. It holds this folder plus `app/`
(the built game with production `node_modules`). Every command below runs from
the unzipped folder.

```
Containerfile        ARG BASE_IMAGE -> COPY app /app -> USER 1001, CMD node bin/curvytron.cjs
app/                 prebuilt game (only in the zip)
manifests/           Deployment, Service, Route + kustomization.yaml   (oc apply -k manifests/)
template.yaml        same objects as an OpenShift Template            (oc process -f ... | oc apply -f -)
build/               ImageStream + BuildConfig for an in-cluster build (optional)
scripts/             build-with-podman.sh, build-in-cluster.sh, deploy.sh
```

## 1. Build the image

The base image is always a parameter. Use any Node.js **20+** image with
`/bin/sh`, `chown` and `chmod`, for example your Quay mirror of
`ubi9/nodejs-22-minimal` (or `ubi9/nodejs-24-minimal`).

**Option A: podman, push to Quay** (works even if Docker builds are disabled)

```sh
podman login quay.example.internal
BASE_IMAGE=quay.example.internal/ubi9/nodejs-22-minimal:latest \
IMAGE=quay.example.internal/games/konec-hry:1.0 \
./scripts/build-with-podman.sh
```

Plain podman works too:
`podman build --build-arg BASE_IMAGE=... -t quay.example.internal/games/konec-hry:1.0 . && podman push ...`

**Option B: in-cluster build with only `oc`** (needs the Docker build strategy)

```sh
oc new-project konec-hry        # or: oc project <existing>
BASE_IMAGE=quay.example.internal/ubi9/nodejs-22-minimal:latest \
PULL_SECRET=quay-pull \
./scripts/build-in-cluster.sh   # -> imagestream konec-hry:1.0 in this namespace
```

`PULL_SECRET` is optional and only needed if Quay requires auth for the base
image. Without the script: `oc apply -k build/`, edit `dockerStrategy.from`
in the BuildConfig, then `oc start-build konec-hry --from-dir=. --follow`.
The image then lives at
`image-registry.openshift-image-registry.svc:5000/<namespace>/konec-hry:1.0`.

## 2. Deploy

Pick one of these.

**`oc apply -k`**: set the image in `manifests/kustomization.yaml`:

```yaml
images:
  - name: konec-hry
    newName: quay.example.internal/games/konec-hry
    newTag: "1.0"
```

```sh
oc apply -k manifests/
oc rollout status deploy/konec-hry
oc get route konec-hry
```

**`oc apply -f`** with the Template (no file edits):

```sh
oc process -f template.yaml -p IMAGE=quay.example.internal/games/konec-hry:1.0 | oc apply -f -
# optional: -p ROUTE_HOST=konec-hry.apps.example.internal
```

**Script**: `IMAGE=quay.example.internal/games/konec-hry:1.0 ./scripts/deploy.sh`
applies the kustomization with that image, waits for the rollout and prints
the URL.

If the namespace can't pull from Quay, create a pull secret and link it:

```sh
oc create secret docker-registry quay-pull --docker-server=quay.example.internal --docker-username=... --docker-password=...
oc secrets link default quay-pull --for=pull
```

## 3. Play

Open the Route URL (`https://...`, or `http://...` if browsers don't trust the
cluster CA) on every machine. Create a room and pick a mode with the gear icon.

## Design notes

- **One replica, `Recreate`.** Rooms and games are in memory. A restart or
  rollout ends running games, so don't redeploy mid-tournament.
- **`restricted-v2` friendly.** Runs as the namespace's random UID with group 0,
  non-root, read-only root filesystem, all capabilities dropped,
  `RuntimeDefault` seccomp. The app never writes to disk (`/tmp` is an
  emptyDir just in case).
- **No CPU limit.** The server runs a 60 fps loop and CFS throttling shows up
  as lag. There's a 100m request and a 512Mi memory limit.
- **WebSockets through the Route.** Edge TLS with `insecureEdgeTerminationPolicy: Allow`,
  and HAProxy `timeout`/`timeout-tunnel` raised to 1h. The client derives
  ws/wss from the page URL, and the server pings every second, so idle
  timeouts don't drop players.
- **Port** is 8020, set by the `PORT` env var (overrides `app/config.json`).
- Not tested on a real cluster yet: the container was tested locally under a
  random UID with a read-only root filesystem, and the scripts against a stub
  `oc`/`podman`.
