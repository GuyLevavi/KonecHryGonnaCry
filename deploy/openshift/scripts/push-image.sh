#!/usr/bin/env bash
# Load the prebuilt Konec Hry image tarball and push it to a registry the cluster can pull from.
# Needs podman (or docker). No internet, no npm, no base image.
#
#   # into the cluster's own registry (default), project konec-hry:
#   ./scripts/push-image.sh ../konec-hry-image-1.2.tar.gz
#
#   # into an internal Quay / mirror registry instead:
#   REGISTRY=quay.example.internal/games ./scripts/push-image.sh ../konec-hry-image-1.2.tar.gz
#
# Env: REGISTRY    where to push (default: the cluster registry's public route + /$NS)
#      NS          namespace (default: current oc project)
#      TLS_VERIFY  default false for the cluster registry route (self-signed CA), true otherwise
set -euo pipefail
TARBALL="${1:?usage: $0 <konec-hry-image-<ver>.tar.gz>}"
ENGINE="$(command -v podman || command -v docker || true)"
[ -n "$ENGINE" ] || { echo "Needs podman or docker" >&2; exit 1; }

echo "Loading $TARBALL"
LOADED="$("$ENGINE" load -i "$TARBALL" | sed -n 's/^Loaded image[^:]*: *//p' | tail -1)"
[ -n "$LOADED" ] || { echo "Could not read the image name from '$ENGINE load'" >&2; exit 1; }
TAG="${LOADED##*:}"
echo "Loaded $LOADED"

if [ -z "${REGISTRY:-}" ]; then
  NS="${NS:-$(oc project -q)}"
  HOST="$(oc get route default-route -n openshift-image-registry -o jsonpath='{.spec.host}' 2>/dev/null || true)"
  if [ -z "$HOST" ]; then
    echo "The cluster registry has no public route. A cluster admin can turn it on once with:" >&2
    echo "  oc patch configs.imageregistry.operator.openshift.io/cluster --type merge -p '{\"spec\":{\"defaultRoute\":true}}'" >&2
    exit 1
  fi
  REGISTRY="$HOST/$NS"
  TLS_VERIFY="${TLS_VERIFY:-false}"
  if [ "$(basename "$ENGINE")" = podman ]; then
    "$ENGINE" login --tls-verify="$TLS_VERIFY" -u "$(oc whoami)" -p "$(oc whoami -t)" "$HOST"
  else
    "$ENGINE" login -u "$(oc whoami)" -p "$(oc whoami -t)" "$HOST"
  fi
  PULL="image-registry.openshift-image-registry.svc:5000/$NS/konec-hry:$TAG"
else
  TLS_VERIFY="${TLS_VERIFY:-true}"
  PULL="$REGISTRY/konec-hry:$TAG"
fi

TARGET="$REGISTRY/konec-hry:$TAG"
"$ENGINE" tag "$LOADED" "$TARGET"
if [ "$(basename "$ENGINE")" = podman ]; then
  "$ENGINE" push --tls-verify="$TLS_VERIFY" "$TARGET"
else
  "$ENGINE" push "$TARGET"
fi

echo
echo "Pushed $TARGET"
echo "Next: IMAGE=$PULL ./scripts/deploy.sh"
