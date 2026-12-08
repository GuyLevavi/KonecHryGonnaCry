#!/usr/bin/env bash
# Build the Konec Hry image with podman and push it to your internal Quay.
# Run from anywhere; uses the bundle root (the folder holding Containerfile and app/).
#
#   BASE_IMAGE=quay.example.internal/ubi9/nodejs-22-minimal:latest \
#   IMAGE=quay.example.internal/games/konec-hry:1.0 \
#   ./scripts/build-with-podman.sh
#
# Env: BASE_IMAGE (required)  Node.js 20+ base image in your registry
#      IMAGE      (required)  where to push the result
#      PUSH=0                 build only, don't push
#      TLS_VERIFY=false       for registries with a private CA you haven't trusted
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
: "${BASE_IMAGE:?set BASE_IMAGE to the Node.js base image in your Quay}"
: "${IMAGE:?set IMAGE to the target image, e.g. quay.example.internal/games/konec-hry:1.0}"
[ -f "$ROOT/app/bin/curvytron.cjs" ] || { echo "No prebuilt app/ in $ROOT. Use the packaged bundle (scripts/package-offline.sh in the repo)." >&2; exit 1; }

podman build --pull=newer --tls-verify="${TLS_VERIFY:-true}" \
  --build-arg BASE_IMAGE="$BASE_IMAGE" -f "$ROOT/Containerfile" -t "$IMAGE" "$ROOT"

if [ "${PUSH:-1}" != 0 ]; then
  podman push --tls-verify="${TLS_VERIFY:-true}" "$IMAGE"
  echo "Pushed $IMAGE"
  echo "Next: set it in manifests/kustomization.yaml (images:) and run: oc apply -k manifests/"
fi
