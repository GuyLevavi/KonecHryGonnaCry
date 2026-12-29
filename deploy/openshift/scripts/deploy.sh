#!/usr/bin/env bash
# Convenience wrapper around "oc apply -k manifests/" that sets the image without
# editing files, then waits for the rollout and prints the URL.
#
#   IMAGE=quay.example.internal/games/konec-hry:1.3 ./scripts/deploy.sh
#
# Env: IMAGE (required)  full image reference (name:tag or name@sha256:...)
#      NS                namespace (default: current oc project)
#      SSO               openshift: sign in with this cluster's accounts
#                        oidc:      sign in with your own provider, from the secret konec-hry-sso
#                        (see SIGN-IN.md; empty: everybody is a guest)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
: "${IMAGE:?set IMAGE to the full image reference}"
NS="${NS:-$(oc project -q)}"
case "${SSO:-}" in ''|openshift|oidc) ;; *) echo "SSO is openshift, oidc or empty" >&2; exit 1;; esac
if [ "${SSO:-}" = oidc ] && ! oc -n "$NS" get secret konec-hry-sso >/dev/null; then
  echo "Create the secret konec-hry-sso first, see SIGN-IN.md" >&2; exit 1
fi

TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
cp -r "$ROOT/manifests" "$ROOT/sso" "$TMP/"
KUSTOMIZATION="$TMP/manifests/kustomization.yaml"
LAST="${IMAGE##*/}"
if [[ "$IMAGE" == *@* ]]; then
  NAME="${IMAGE%@*}"; REF="digest: ${IMAGE#*@}"
elif [[ "$LAST" == *:* ]]; then
  NAME="${IMAGE%:*}"; REF="newTag: \"${LAST##*:}\""
else
  NAME="$IMAGE"; REF="newTag: latest"
fi
# Replace the images: block.
sed -i '/^images:/,$d' "$KUSTOMIZATION"
printf 'images:\n  - name: konec-hry\n    newName: %s\n    %s\n' "$NAME" "$REF" >> "$KUSTOMIZATION"

TARGET="$TMP/manifests"
if [ -n "${SSO:-}" ]; then
  TARGET="$TMP/sso"
  # Sign-in needs the final address, so the Route goes first.
  oc -n "$NS" apply -f "$TMP/manifests/route.yaml"
  HOST=""
  for _ in $(seq 20); do
    HOST="$(oc -n "$NS" get route konec-hry -o jsonpath='{.spec.host}')"
    [ -n "$HOST" ] && break
    sleep 1
  done
  [ -n "$HOST" ] || { echo "The route konec-hry has no host" >&2; exit 1; }
  sed -i "s|value: https://konec-hry.apps.example.internal|value: https://$HOST|" "$TMP/sso/data.yaml"
  if [ "$SSO" = oidc ]; then
    sed -i 's|path: openshift-login.yaml|path: oidc.yaml|' "$TMP/sso/kustomization.yaml"
  fi
fi

oc -n "$NS" apply -k "$TARGET"
oc -n "$NS" rollout status deploy/konec-hry --timeout=180s
HOST="$(oc -n "$NS" get route konec-hry -o jsonpath='{.spec.host}')"
echo
echo "Konec Hry is up: https://$HOST  (or http://$HOST if the cluster CA isn't trusted)"
if [ -n "${SSO:-}" ]; then
  echo "Sign-in works on the https address only."
  oc -n "$NS" logs deploy/konec-hry | grep "Sign-in is off" || true
fi
