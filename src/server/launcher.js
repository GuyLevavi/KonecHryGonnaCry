var config,
    packageInfo = require('../package.json');

try {
    config = require('../config.json');
} catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') {
        console.error('config.json is ignored:', error.message);
    }

    config = {
        port: 8020,
        inspector: { enabled: false }
    };
}

// PORT (env) overrides config.json, handy for containers and local runs.
if (process.env.PORT) {
    config.port = parseInt(process.env.PORT, 10);
}

// Minutes before a room where every player is away closes (0: never). IDLE_MINUTES (env) overrides config.json.
var idleMinutes = parseFloat(process.env.IDLE_MINUTES || config.idleMinutes);

if (idleMinutes >= 0) {
    RoomController.prototype.idleTime = idleMinutes * 60000;
}

/**
 * Sign-in, stats and ratings, if a provider is set up (doc/sso.md). Without one everybody is a guest.
 *
 * @param {Object} config
 * @param {Object} env
 *
 * @return {Object} {sso, ranking}
 */
function createAccounts(config, env)
{
    var auth = Object.assign({}, config.auth),
        names = {
            provider: 'SSO_PROVIDER', publicUrl: 'PUBLIC_URL', issuer: 'OIDC_ISSUER', clientId: 'OIDC_CLIENT_ID',
            clientSecret: 'OIDC_CLIENT_SECRET', scopes: 'OIDC_SCOPES', nameClaim: 'OIDC_NAME_CLAIM', sessionSecret: 'SESSION_SECRET'
        },
        directory = path.resolve(env.DATA_DIR || config.dataDir || 'data'),
        openshift, missing, secret, file;

    Object.keys(names).forEach(function (name) {
        auth[name] = env[names[name]] || auth[name];
    });

    openshift = auth.provider === 'openshift';
    missing   = (openshift ? ['publicUrl'] : SingleSignOn.required).filter(function (name) { return !auth[name]; });

    if (missing.length) {
        if (openshift || auth.issuer || auth.clientId) {
            console.error('Sign-in is off: %s missing.', missing.map(function (name) { return names[name]; }).join(', '));
        }

        return {};
    }

    try {
        fs.mkdirSync(directory, {recursive: true});

        if (auth.sessionSecret) {
            secret = crypto.createHash('sha256').update(String(auth.sessionSecret)).digest();
        } else {
            file = path.join(directory, 'session.key');

            // Missing, or damaged by a crash or a full disk
            if (!fs.existsSync(file) || fs.statSync(file).size !== 32) {
                fs.writeFileSync(file + '.new', crypto.randomBytes(32), {mode: 0o600});
                fs.renameSync(file + '.new', file);
            }

            secret = fs.readFileSync(file);
        }

        return {
            sso: openshift ? new SingleSignOnOpenShift(auth, secret) : new SingleSignOn(auth, secret),
            ranking: new Ranking(directory)
        };
    } catch (error) {
        // The game itself goes on: everybody is a guest
        console.error('Sign-in is off:', error.message);

        return {};
    }
}

var server = new Server(Object.assign({ port: config.port }, createAccounts(config, process.env)));

if (config.inspector && config.inspector.enabled) {
    try {
      new Inspector(server, config.inspector);
    } catch (error) {
        console.error('Inspector error:', error);
    }
}

module.exports = server;
