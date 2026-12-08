#!/usr/bin/env bash
# Build the Konec Hry image inside OpenShift (binary Docker build), needing only oc.
# The result lands in the ImageStream konec-hry:1.2 of the current/selected namespace.
#
#   BASE_IMAGE=quay.example.internal/ubi9/nodejs-22-minimal:latest ./scripts/build-in-cluster.sh
#
# Env: BASE_IMAGE (required)  Node.js 20+ base image in your Quay
#      NS                     namespace (default: current oc project)
#      PULL_SECRET            secret name for pulling BASE_IMAGE, if Quay needs auth
#
# Needs the Docker build strategy (system:build-strategy-docker). If your cluster
# forbids it, use build-with-podman.sh instead.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
: "${BASE_IMAGE:?set BASE_IMAGE to the Node.js base image in your Quay}"
[ -f "$ROOT/app/bin/curvytron.cjs" ] || { echo "No prebuilt app/ in $ROOT. Use the packaged bundle (scripts/package-offline.sh in the repo)." >&2; exit 1; }
NS="${NS:-$(oc project -q)}"

oc -n "$NS" apply -k "$ROOT/build"
PATCH="{\"spec\":{\"strategy\":{\"dockerStrategy\":{\"from\":{\"kind\":\"DockerImage\",\"name\":\"$BASE_IMAGE\"}}}}}"
oc -n "$NS" patch bc/konec-hry --type=merge -p "$PATCH"
if [ -n "${PULL_SECRET:-}" ]; then
  oc -n "$NS" patch bc/konec-hry --type=merge -p "{\"spec\":{\"strategy\":{\"dockerStrategy\":{\"pullSecret\":{\"name\":\"$PULL_SECRET\"}}}}}"
fi

# Upload only what the Containerfile needs.
CTX="$(mktemp -d)"; trap 'rm -rf "$CTX"' EXIT
cp -r "$ROOT/Containerfile" "$ROOT/app" "$CTX/"
oc -n "$NS" start-build konec-hry --from-dir="$CTX" --follow

echo
echo "Built image-registry.openshift-image-registry.svc:5000/$NS/konec-hry:1.2"
echo "Next: set it in manifests/kustomization.yaml (images:), then: oc -n $NS apply -k manifests/"
