# Konec Hry on OpenShift (airgapped), step by step

This runs Konec Hry as one pod behind a Route on a disconnected OpenShift
cluster. Nothing here needs the internet, an npm registry or Red Hat's
registries. You carry two files into the airgap:

| File | What it is |
|---|---|
| `konec-hry-openshift-<ver>.zip` | This folder: manifests, Template, scripts, plus `app/` (the prebuilt game) |
| `konec-hry-image-<ver>.tar.gz` | The ready-made container image (`podman load` / `docker load`) |

If you only have the zip, you can still build the image inside the airgap
(section 5).

```
Containerfile   how the image is built (only needed for section 5)
app/            the prebuilt game (only in the zip)
manifests/      Deployment, Service, Route + kustomization.yaml   (oc apply -k manifests/)
sso/            optional sign-in, stats and ratings on top of manifests/ (section 6)
SIGN-IN.md      the full guide to sign-in (doc/sso.md in the repository)
template.yaml   the same objects as an OpenShift Template          (oc process -f ... | oc apply -f -)
build/          ImageStream + BuildConfig for an in-cluster build (section 5)
scripts/        push-image.sh, deploy.sh, build-with-podman.sh, build-in-cluster.sh
```

## 0. What you need

- The `oc` command line tool, on a machine inside the airgap that can reach
  the cluster's API (`https://api.<cluster>:6443`).
- An OpenShift user that can create a project. Step 2 needs a cluster admin
  **once**, unless you push to your own registry instead.
- `podman` (or `docker`) on that same machine, to load and push the image.

## 1. Log in and create a project

```sh
oc login https://api.<cluster>:6443 -u <user>     # or paste the "Copy login command" token from the web console
oc new-project konec-hry
unzip konec-hry-openshift-<ver>.zip && cd konec-hry-openshift-<ver>
```

Every command below runs from that unzipped folder.

## 2. Put the image where the cluster can pull it

**Option A: the cluster's own registry (simplest, no Quay needed).**
The built-in registry needs a public route so podman can push to it. A
cluster admin turns it on once:

```sh
oc patch configs.imageregistry.operator.openshift.io/cluster --type merge -p '{"spec":{"defaultRoute":true}}'
```

Then, as your normal user, in project `konec-hry`:

```sh
./scripts/push-image.sh ../konec-hry-image-<ver>.tar.gz
```

It loads the tarball, logs podman in with your `oc` token, and pushes to
`<registry route>/konec-hry/konec-hry:<ver>`. The pod pulls it as
`image-registry.openshift-image-registry.svc:5000/konec-hry/konec-hry:<ver>`,
which is already the default in `manifests/kustomization.yaml`.

**Option B: an internal Quay or mirror registry you already have.**

```sh
podman login quay.example.internal
REGISTRY=quay.example.internal/games ./scripts/push-image.sh ../konec-hry-image-<ver>.tar.gz
```

If that registry needs a password to pull, let the project use it:

```sh
oc create secret docker-registry quay-pull --docker-server=quay.example.internal --docker-username=... --docker-password=...
oc secrets link default quay-pull --for=pull
```

## 3. Deploy

```sh
IMAGE=image-registry.openshift-image-registry.svc:5000/konec-hry/konec-hry:<ver> ./scripts/deploy.sh
```

(For Option B use `IMAGE=quay.example.internal/games/konec-hry:<ver>`.)
The script applies `manifests/` with that image, waits for the pod and prints
the URL. Without the script, either of these does the same:

```sh
oc apply -k manifests/                       # uses the image set in manifests/kustomization.yaml
oc process -f template.yaml -p IMAGE=<image> | oc apply -f -     # optional: -p ROUTE_HOST=games.apps.example.internal
```

## 4. Play

```sh
oc get route konec-hry
```

Open that host on every player's machine, `https://...`, or `http://...` if
browsers don't trust the cluster's certificate. Create a room, click the gear
to pick a preset or mode.

Useful commands:

```sh
oc get pods                        # one konec-hry pod, Running, 1/1
oc logs deploy/konec-hry           # server log
oc rollout restart deploy/konec-hry   # restart (ends running games)
oc delete project konec-hry        # remove everything
```

Upgrading later: push the new tarball (step 2), then run step 3 with the new
tag. A rollout ends running games, so don't upgrade mid-tournament.

## 5. No image tarball? Build it inside the airgap

The `Containerfile` builds from the prebuilt `app/`, so it needs no npm
registry, only a Node.js 20+ base image that the cluster or your Quay
already has (for example `ubi9/nodejs-22-minimal`, or the `openshift/nodejs`
image stream).

```sh
# with podman, then push
BASE_IMAGE=quay.example.internal/ubi9/nodejs-22-minimal:latest \
IMAGE=quay.example.internal/games/konec-hry:<ver> ./scripts/build-with-podman.sh

# or inside the cluster with only oc (needs the Docker build strategy);
# list the Node.js tags your cluster has with: oc get is nodejs -n openshift
BASE_IMAGE=image-registry.openshift-image-registry.svc:5000/openshift/nodejs:<tag> \
./scripts/build-in-cluster.sh      # -> image-registry.openshift-image-registry.svc:5000/konec-hry/konec-hry:1.6
```

## 6. Optional: sign-in, stats and ranked matches

Without this everybody plays as a guest. To let people sign in with the same
account they use for this OpenShift cluster, add `SSO=openshift` to step 3:

```sh
SSO=openshift IMAGE=<image> ./scripts/deploy.sh
```

You need no cluster admin and nobody has to register the game: it signs people in
through its own service account. It also asks the cluster for a 1 GiB volume,
where the ratings and stats live. For another provider (Keycloak, Entra ID,
AD FS...) use `SSO=oidc`; see `SIGN-IN.md`. Keep the same `SSO=` when you
upgrade, or sign-in is switched off (the volume stays).

## Troubleshooting

| You see | Likely cause and fix |
|---|---|
| Pod stuck in `ImagePullBackOff` | The image reference is wrong, or the project can't read it. `oc describe pod -l app.kubernetes.io/name=konec-hry` shows the reason. For Option B link the pull secret (step 2). |
| `push-image.sh` says the registry has no public route | Ask a cluster admin to run the `oc patch` line in step 2, or use Option B. |
| podman push fails with a certificate error | The registry route uses the cluster's own CA. The script already passes `--tls-verify=false` for it; for Quay set `TLS_VERIFY=false`. |
| Pod stays `Pending` with `SSO=` set | The cluster has no default storage class. Pick one from `oc get storageclass`, set it in `sso/pvc.yaml`, run `oc delete pvc konec-hry-data` and deploy again. |
| The page loads but the game never connects | Something between the browser and the Route blocks WebSockets. The Route already raises the HAProxy timeouts to 1 hour. Try the `http://` URL. |

## Design notes

- **One replica, `Recreate`.** Rooms and games live in memory. A restart or
  rollout ends running games.
- **`restricted-v2` friendly.** Runs as the project's random UID with group 0,
  non-root, read-only root filesystem, no capabilities, `RuntimeDefault`
  seccomp. The app writes only to `/data`, and only when sign-in is set up
  (`/tmp` is an emptyDir just in case).
- **No CPU limit.** The server runs a 60 fps loop and CFS throttling shows up
  as lag. There's a 100m request and a 512Mi memory limit.
- **WebSockets through the Route.** Edge TLS with `insecureEdgeTerminationPolicy: Allow`,
  HAProxy `timeout`/`timeout-tunnel` at 1h. The client picks ws/wss from the
  page URL and the server pings every second.
- **Port** 8020, from the `PORT` env var.
- **The image tarball** is built on the Docker Hub `node:22-slim` image
  (Debian, Node 22) with this Containerfile. It has been run locally under a
  random UID with a read-only root filesystem. It has **not** run on a real
  OpenShift cluster yet.
