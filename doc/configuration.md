## Configuration

To setup a custom configuration, duplicate `config.json.sample` to `config.json`:

    cp config.json.sample config.json

Details of `config.json`:

```json
{
    "port": 8020,
    "idleMinutes": 10,
    "googleAnalyticsId": null,
    "inspector": {
        "enabled": false,
        "host": "127.0.0.1",
        "port": 8086,
        "username": "root",
        "password": "root",
        "database": "curvytron"
    }
}
```

## Configuration reference

| Variable | Description | Default value | Type | Required |
| -------- | ----------- | ------------- | ---- | -------- |
| port | The port on which Curvytron server will run | 8020 | Number | Required |
| idleMinutes | Minutes before a room where every player is away closes (0: never). The `IDLE_MINUTES` environment variable overrides it | 10 | Number | Optional |
| googleAnalyticsId | Google Analytics Identifier | null | String | Optional |

__Sign-in, stats and ranked matches:__

Off until a provider is set up. [Sign-in](sso.md) explains what to set and where to get the values. The environment variable wins over `config.json`.

| Variable | Environment | Description | Default value |
| -------- | ----------- | ----------- | ------------- |
| auth.provider | `SSO_PROVIDER` | `oidc`, or `openshift` for the login of the cluster the game runs on | oidc |
| auth.publicUrl | `PUBLIC_URL` | The address players open, for example `https://games.example.com` | null |
| auth.issuer | `OIDC_ISSUER` | The provider's address | null |
| auth.clientId | `OIDC_CLIENT_ID` | The game's id at the provider | null |
| auth.clientSecret | `OIDC_CLIENT_SECRET` | The game's password at the provider | null |
| auth.scopes | `OIDC_SCOPES` | What to ask the provider for | openid profile |
| auth.nameClaim | `OIDC_NAME_CLAIM` | Which field holds the name to show | name, then the username |
| auth.sessionSecret | `SESSION_SECRET` | Key for the sign-in cookies. Made and kept in `dataDir` if empty | null |
| dataDir | `DATA_DIR` | Folder for ratings and stats. Keep it across restarts | data |

__Inspector:__

The inspector watch the server to provides statistics like:
* Total of played games
* Number of players per game
* Game duration
* CPU / Memory usage of the server
* ...

| Variable | Description | Default value | Type | Required |
| -------- | ----------- | ------------- | ---- | -------- |
| enabled | Enable/Disable the Inspector | false | Boolean | Required |
| host | InfluxDb host | 127.0.0.1 | String | Required |
| port | InfluxDb port | 8086 | Number | Required |
| username | InfluxDb username | root | String | Required |
| password | InfluxDb password | root | String | Required |
| database | InfluxDb database | curvytorn | String | Required |
