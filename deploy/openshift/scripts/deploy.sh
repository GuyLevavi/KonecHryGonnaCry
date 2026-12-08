#!/usr/bin/env bash
# Convenience wrapper around "oc apply -k manifests/" that sets the image without
# editing files, then waits for the rollout and prints the URL.
#
#   IMAGE=quay.example.internal/games/konec-hry:1.2 ./scripts/deploy.sh
#
# Env: IMAGE (required)  full image reference (name:tag or name@sha256:...)
#      NS                namespace (default: current oc project)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
: "${IMAGE:?set IMAGE to the full image reference}"
NS="${NS:-$(oc project -q)}"

TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
cp "$ROOT"/manifests/*.yaml "$TMP/"
LAST="${IMAGE##*/}"
if [[ "$IMAGE" == *@* ]]; then
  NAME="${IMAGE%@*}"; REF="digest: ${IMAGE#*@}"
elif [[ "$LAST" == *:* ]]; then
  NAME="${IMAGE%:*}"; REF="newTag: \"${LAST##*:}\""
else
  NAME="$IMAGE"; REF="newTag: latest"
fi
# Replace the images: block.
sed -i '/^images:/,$d' "$TMP/kustomization.yaml"
printf 'images:\n  - name: konec-hry\n    newName: %s\n    %s\n' "$NAME" "$REF" >> "$TMP/kustomization.yaml"

oc -n "$NS" apply -k "$TMP"
oc -n "$NS" rollout status deploy/konec-hry --timeout=180s
HOST="$(oc -n "$NS" get route konec-hry -o jsonpath='{.spec.host}')"
echo
echo "Konec Hry is up: https://$HOST  (or http://$HOST if the cluster CA isn't trusted)"
