# Sign-in, stats and ranked matches

Until you set up sign-in, everybody is a guest and the game works as it always did.

With sign-in, people click **Sign in**, log in where they always do (the game never sees their password) and come back to the same room. Then they get a rating, a place on the leaderboards and private stats. Guests can still play every casual room and watch ranked ones.

There are two ways to set it up:

| | Use it when | What you need from others |
|---|---|---|
| [A. OpenShift login](#a-openshift-login) | The game runs on OpenShift and all players have an account on that cluster | Nothing |
| [B. Your company's SSO](#b-your-companys-sso) | Players don't have cluster accounts, or the game runs somewhere else | Three values from whoever runs the SSO |

Not sure about A? Send a player the address of the cluster's web console. If they can log in, A works for them.

## A. OpenShift login

```sh
SSO=openshift IMAGE=<image> ./scripts/deploy.sh
```

This is step 3 of the [OpenShift guide](../deploy/openshift/README.md) with `SSO=openshift` in front. You don't need a cluster admin. The game uses its own service account to ask the cluster who signed in. The first time, OpenShift asks each player to allow the game to read their username, and that is all the game can see.

## B. Your company's SSO

Almost every SSO speaks OpenID Connect: Keycloak, Entra ID (Azure AD), AD FS, Okta, Google and others. Whoever runs it has to add the game once. You can send them this:

> Please register a new OpenID Connect application for our game.
>
> - Name: Konec Hry
> - Type: web application, confidential client, authorization code flow (with PKCE)
> - Redirect URI: `https://<address of the game>/auth/callback`
> - Scopes: `openid profile`
>
> Please send me the **issuer address**, the **client ID** and the **client secret**.

The issuer usually looks like this:

| Provider | Issuer |
|---|---|
| Keycloak | `https://<host>/realms/<realm>` |
| Entra ID | `https://login.microsoftonline.com/<tenant id>/v2.0` |
| AD FS | `https://<host>/adfs` |
| Okta | `https://<company>.okta.com` |
| Google | `https://accounts.google.com` |

To check it, open `<issuer>/.well-known/openid-configuration` in a browser. You should see a page of JSON.

**On OpenShift**, put the three values in a secret and deploy with `SSO=oidc`:

```sh
oc create secret generic konec-hry-sso \
  --from-literal=OIDC_ISSUER=https://... \
  --from-literal=OIDC_CLIENT_ID=... \
  --from-literal=OIDC_CLIENT_SECRET=...
SSO=oidc IMAGE=<image> ./scripts/deploy.sh
```

If the SSO uses your company's own certificate, add it before you deploy: `oc create configmap konec-hry-ca --from-file=ca.crt=<file>`.

**With Docker or Podman**, keep `/data` on a volume so that the ratings survive:

```sh
docker run -d -p 8020:8020 -v konec-hry-data:/data \
  -e PUBLIC_URL=https://games.example.com \
  -e OIDC_ISSUER=https://... -e OIDC_CLIENT_ID=... -e OIDC_CLIENT_SECRET=... \
  <image>
```

**With plain Node.js**, set the same variables, or fill in `auth` in `config.json`.

`PUBLIC_URL` is the address players type, without a slash at the end. It must be the same host as in the redirect URI.

## How ranked works

- The host of a room switches **Ranked** on. The rules are then the Achtung preset, the same in every ranked room.
- Everybody starts at 1000. After a match, each player is compared with every other player by final place. Beating someone rated higher gains more. What one player gains, others lose.
- A player shows on the ranked leaderboard after 5 ranked matches, and drops off after 60 days without one. Their rating is kept.
- The match starts when everyone is ready. Nobody can join a ranked match once it runs, only watch. In casual rooms the host can let people in mid-game.
- The casual leaderboard counts games with at least two signed-in players, in any mode, and changes no rating. The 60 days apply there too.

What stops cheating:

- One account is one player. The server decides everything that happens in the match.
- Leaving counts as last place, also when everyone leaves: the first to go is last. If everyone drops out within 10 seconds, the score decides. Someone who loses their connection has 60 seconds per match in total to come back.
- The host can't stop the match, kick anyone or change the rules while it runs.
- After 10 matches in 24 hours between the same two people, each further one counts for less, so trading wins with a friend stops paying off.

What it can't stop: a program that steers for the player, two friends helping each other against a third, or one person with two accounts at your SSO.

## What others can see

- **Everyone, guests too:** the name from the SSO, rating, wins, games, win rate and kills.
- **Only you:** results against each opponent, how you crash, your last games, best rating and time played.
- Email addresses and passwords are not stored.

## The data

Everything is in the data folder (`/data` in the container):

- `matches.jsonl` has one line per match. The ratings are worked out from it when the server starts. To undo a match, stop the server, delete its line and start again.
- `session.key` keeps people signed in across restarts. Delete it to sign everybody out.

Copy the folder to back it up. People stay signed in for 7 days. **Sign out** signs out of the game only, not of the SSO.

## If something goes wrong

The server log says why. On OpenShift: `oc logs deploy/konec-hry`.

| You see | Likely cause and fix |
|---|---|
| No **Sign in** link | No provider is set up. The log has a line that starts with `Sign-in is off` and names what is missing. |
| "redirect_uri" error on the SSO's page | The redirect URI registered there isn't exactly `<PUBLIC_URL>/auth/callback`. |
| Certificate error in the log (OpenShift login) | The cluster's login page uses a company certificate. Make a file with both: `(oc get cm kube-root-ca.crt -o jsonpath='{.data.ca\.crt}'; cat company-ca.crt) > both.crt`, then `oc create configmap konec-hry-ca --from-file=ca.crt=both.crt`, and in `sso/openshift-login.yaml` set `NODE_EXTRA_CA_CERTS` to `/etc/konec-hry-ca/ca.crt`. Deploy again. |
| Certificate error in the log (company SSO) | Add the company's certificate: the `konec-hry-ca` configmap above, or `NODE_EXTRA_CA_CERTS=<file>` elsewhere. |
| OpenShift login fails on every try | The cluster may use an outside SSO directly. If `oc get authentication.config/cluster -o jsonpath='{.spec.type}'` says `OIDC`, use way B with that SSO. |
| Sign-in works, but not at the `http://` address | Expected: sign-in moves people to the `https://` address. |
