/**
 * Single sign-on with OpenID Connect (authorization code flow with PKCE).
 *
 * The provider is only configuration: anything that publishes
 * <issuer>/.well-known/openid-configuration works (Keycloak, Entra ID, AD FS, Okta, Google...).
 * See doc/sso.md.
 *
 * Who is signed in lives in an encrypted cookie: nothing to store on the server.
 *
 * @param {Object} config {issuer, clientId, clientSecret, publicUrl, scopes, nameClaim}
 * @param {Buffer} secret 32 bytes, seals the cookies
 * @param {Function} fetcher fetch, replaced in tests
 */
function SingleSignOn(config, secret, fetcher)
{
    this.issuer       = String(config.issuer);
    this.clientId     = String(config.clientId);
    this.clientSecret = config.clientSecret ? String(config.clientSecret) : null;
    this.publicUrl    = String(config.publicUrl).replace(/\/+$/, '');
    this.scopes       = config.scopes || 'openid profile email';
    this.nameClaim    = config.nameClaim || null;
    this.secret       = secret;
    this.fetch        = fetcher || fetch;
    this.secure       = new URL(this.publicUrl).protocol === 'https:';
    this.origin       = new URL(this.publicUrl).origin;
    this.provider     = null;
    this.providerTime = 0;
    this.keys         = [];

    this.checkUrl(this.issuer);
}

/**
 * Settings without which there is no sign-in
 *
 * @type {Array}
 */
SingleSignOn.required = ['issuer', 'clientId', 'publicUrl'];

/**
 * How long a sign-in lasts
 *
 * @type {Number}
 */
SingleSignOn.prototype.sessionTime = 7 * 24 * 3600 * 1000;

/**
 * How long someone can take on the provider's login page
 *
 * @type {Number}
 */
SingleSignOn.prototype.loginTime = 10 * 60 * 1000;

/**
 * How long the provider's description is kept
 *
 * @type {Number}
 */
SingleSignOn.prototype.providerCache = 3600 * 1000;

/**
 * Clock difference allowed with the provider (seconds)
 *
 * @type {Number}
 */
SingleSignOn.prototype.leeway = 120;

/**
 * Cookie names
 *
 * @type {String}
 */
SingleSignOn.prototype.sessionCookie = 'konec_session';
SingleSignOn.prototype.loginCookie   = 'konec_login';

/**
 * Signature algorithms accepted for ID tokens. Public key ones only: never "none", never HMAC.
 *
 * @type {Object}
 */
SingleSignOn.prototype.algorithms = {
    RS256: {kty: 'RSA', hash: 'sha256'},
    RS384: {kty: 'RSA', hash: 'sha384'},
    RS512: {kty: 'RSA', hash: 'sha512'},
    PS256: {kty: 'RSA', hash: 'sha256', pss: 32},
    PS384: {kty: 'RSA', hash: 'sha384', pss: 48},
    PS512: {kty: 'RSA', hash: 'sha512', pss: 64},
    ES256: {kty: 'EC', crv: 'P-256', hash: 'sha256'},
    ES384: {kty: 'EC', crv: 'P-384', hash: 'sha384'}
};

/**
 * The provider must be reached over https, except on this machine
 *
 * @param {String} url
 *
 * @return {String}
 */
SingleSignOn.prototype.checkUrl = function(url)
{
    var parsed = new URL(url);

    if (parsed.protocol !== 'https:' && ['localhost', '127.0.0.1', '[::1]'].indexOf(parsed.hostname) < 0) {
        throw new Error('The sign-in provider must use https: ' + url);
    }

    return url;
};

/**
 * Encrypt data for a cookie
 *
 * @param {String} purpose A cookie sealed for one purpose does not open for another
 * @param {Object} data
 * @param {Number} time How long it stays valid (ms)
 *
 * @return {String}
 */
SingleSignOn.prototype.seal = function(purpose, data, time)
{
    var iv     = crypto.randomBytes(12),
        cipher = crypto.createCipheriv('aes-256-gcm', this.secret, iv),
        body;

    cipher.setAAD(Buffer.from(purpose));
    body = Buffer.concat([cipher.update(JSON.stringify({until: Date.now() + time, data: data}), 'utf8'), cipher.final()]);

    return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
};

/**
 * Decrypt a cookie. null if it was tampered with, has expired, or is not ours.
 *
 * @param {String} purpose
 * @param {String} value
 *
 * @return {Object|null}
 */
SingleSignOn.prototype.open = function(purpose, value)
{
    try {
        var raw      = Buffer.from(String(value), 'base64url'),
            decipher = crypto.createDecipheriv('aes-256-gcm', this.secret, raw.subarray(0, 12), {authTagLength: 16}),
            content;

        decipher.setAAD(Buffer.from(purpose));
        decipher.setAuthTag(raw.subarray(12, 28));
        content = JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8'));

        return content.until > Date.now() ? content.data : null;
    } catch (error) {
        return null;
    }
};

/**
 * Read a cookie from a request
 *
 * @param {Object} request
 * @param {String} name
 *
 * @return {String|null}
 */
SingleSignOn.prototype.getCookie = function(request, name)
{
    var parts = String(request.headers.cookie || '').split(';');

    for (var part, i = 0; i < parts.length; i++) {
        part = parts[i].trim();

        if (part.indexOf(name + '=') === 0) {
            return part.substr(name.length + 1);
        }
    }

    return null;
};

/**
 * Cookie options
 *
 * @param {Number} time
 *
 * @return {Object}
 */
SingleSignOn.prototype.getCookieOptions = function(time)
{
    return {httpOnly: true, secure: this.secure, sameSite: 'lax', path: '/', maxAge: time};
};

/**
 * Who is behind this request?
 *
 * @param {Object} request
 *
 * @return {Object|null} {key: String, name: String}
 */
SingleSignOn.prototype.getAccount = function(request)
{
    var cookie  = this.getCookie(request, this.sessionCookie),
        account = cookie ? this.open('session', cookie) : null;

    return account && account.key ? {key: account.key, name: account.name} : null;
};

/**
 * Who is behind this WebSocket? Pages of other sites can open sockets to us: they stay guests.
 *
 * @param {Object} request
 *
 * @return {Object|null}
 */
SingleSignOn.prototype.getSocketAccount = function(request)
{
    return request.headers.origin === this.origin ? this.getAccount(request) : null;
};

/**
 * Get JSON from the provider
 *
 * @param {String} url
 * @param {Object} options
 *
 * @return {Promise}
 */
SingleSignOn.prototype.request = async function(url, options)
{
    var response, body;

    // Global fetch, not a method call on this object
    var fetcher = this.fetch;

    try {
        response = await fetcher(this.checkUrl(url), Object.assign({redirect: 'error', signal: AbortSignal.timeout(10000)}, options));
    } catch (error) {
        throw new Error('Could not reach ' + url + ': ' + (error.cause ? error.cause.message : error.message), {cause: error});
    }

    try {
        body = await response.json();
    } catch (error) {
        throw new Error(url + ' answered ' + response.status + ' without JSON', {cause: error});
    }

    if (!response.ok) {
        throw new Error(url + ' answered ' + response.status + ' ' + (body.error || '') + ' ' + (body.error_description || ''));
    }

    return body;
};

/**
 * The provider's description: where to log in, where to get tokens and keys
 *
 * @return {Promise}
 */
SingleSignOn.prototype.getProvider = async function()
{
    if (!this.provider || Date.now() - this.providerTime > this.providerCache) {
        var provider = await this.request(this.issuer.replace(/\/+$/, '') + '/.well-known/openid-configuration');

        if (provider.issuer !== this.issuer) {
            throw new Error('The provider calls itself "' + provider.issuer + '": set the issuer to exactly that (now "' + this.issuer + '")');
        }

        this.provider     = provider;
        this.providerTime = Date.now();
    }

    return this.provider;
};

/**
 * Where to come back to in the game after signing in: only a page of the game itself
 *
 * @param {String} path
 *
 * @return {String}
 */
SingleSignOn.prototype.cleanReturn = function(path)
{
    return typeof(path) === 'string' && path.length < 300 && /^\/(room|game|stats)[A-Za-z0-9%?=&/_.!~*'()-]*$/.test(path) ? path : '/';
};

/**
 * Start signing in
 *
 * @param {String} returnTo
 *
 * @return {Promise} {url, cookie}
 */
SingleSignOn.prototype.start = async function(returnTo)
{
    var provider = await this.getProvider(),
        login = {
            state: crypto.randomBytes(24).toString('base64url'),
            nonce: crypto.randomBytes(24).toString('base64url'),
            verifier: crypto.randomBytes(48).toString('base64url'),
            returnTo: this.cleanReturn(returnTo)
        },
        url = new URL(this.checkUrl(provider.authorization_endpoint));

    url.searchParams.set('response_type', 'code');
    url.searchParams.set('client_id', this.clientId);
    url.searchParams.set('redirect_uri', this.publicUrl + '/auth/callback');
    url.searchParams.set('scope', this.scopes);
    url.searchParams.set('state', login.state);
    url.searchParams.set('nonce', login.nonce);
    url.searchParams.set('code_challenge', crypto.createHash('sha256').update(login.verifier).digest('base64url'));
    url.searchParams.set('code_challenge_method', 'S256');

    return {url: url.toString(), cookie: this.seal('login', login, this.loginTime)};
};

/**
 * Finish signing in, once the provider sent the browser back
 *
 * @param {Object} query
 * @param {String} cookie
 *
 * @return {Promise} {account, returnTo}
 */
SingleSignOn.prototype.finish = async function(query, cookie)
{
    var login = cookie ? this.open('login', cookie) : null;

    if (!login || typeof(query.state) !== 'string' || query.state !== login.state) {
        throw new Error('This sign-in was not started here, or took too long');
    }

    if (query.error || typeof(query.code) !== 'string') {
        throw new Error('The provider refused: ' + (query.error_description || query.error || 'no code'));
    }

    var person = await this.getPerson(await this.getTokens(query.code, login.verifier), login);

    return {
        account: {key: this.getKey(person.subject), name: person.name || 'Player'},
        returnTo: login.returnTo
    };
};

/**
 * Who signed in?
 *
 * @param {Object} tokens
 * @param {Object} login
 *
 * @return {Promise} {subject, name}
 */
SingleSignOn.prototype.getPerson = async function(tokens, login)
{
    var claims = await this.checkToken(tokens.id_token, login.nonce),
        name   = this.findName(claims);

    if (!name) {
        name = this.findName(await this.getUserInfo(tokens.access_token, claims.sub) || {});
    }

    return {subject: claims.sub, name: name};
};

/**
 * The game's own password at the provider
 *
 * @return {String|null}
 */
SingleSignOn.prototype.getClientSecret = function()
{
    return this.clientSecret;
};

/**
 * Exchange the code for tokens
 *
 * @param {String} code
 * @param {String} verifier
 *
 * @return {Promise}
 */
SingleSignOn.prototype.getTokens = async function(code, verifier)
{
    var provider = await this.getProvider(),
        methods  = provider.token_endpoint_auth_methods_supported || ['client_secret_basic'],
        secret   = this.getClientSecret(),
        headers  = {'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json'},
        body     = new URLSearchParams({
            grant_type: 'authorization_code',
            code: code,
            redirect_uri: this.publicUrl + '/auth/callback',
            code_verifier: verifier
        });

    if (secret && methods.indexOf('client_secret_basic') >= 0) {
        headers.Authorization = 'Basic ' + Buffer.from(
            encodeURIComponent(this.clientId) + ':' + encodeURIComponent(secret)
        ).toString('base64');
    } else {
        body.set('client_id', this.clientId);

        if (secret) {
            body.set('client_secret', secret);
        }
    }

    return this.request(provider.token_endpoint, {method: 'POST', headers: headers, body: body.toString()});
};

/**
 * Find the provider's public key that signed a token
 *
 * @param {Object} header
 *
 * @return {Promise}
 */
SingleSignOn.prototype.getKeyFor = async function(header)
{
    var algorithm = this.algorithms[header.alg],
        find = function (keys) {
            var fitting = keys.filter(function (key) {
                return key.kty === algorithm.kty &&
                    (!algorithm.crv || key.crv === algorithm.crv) &&
                    (!key.use || key.use === 'sig') &&
                    (!key.alg || key.alg === header.alg) &&
                    (typeof(header.kid) === 'undefined' || key.kid === header.kid);
            });

            return fitting.length === 1 ? fitting[0] : null;
        },
        key = find(this.keys);

    if (!key) {
        // Providers change keys now and then
        this.keys = (await this.request((await this.getProvider()).jwks_uri)).keys || [];
        key       = find(this.keys);
    }

    if (!key) {
        throw new Error('No key of the provider fits this token');
    }

    return crypto.createPublicKey({key: key, format: 'jwk'});
};

/**
 * Check an ID token: signature, who issued it, for whom, until when, for which sign-in
 *
 * @param {String} token
 * @param {String} nonce
 *
 * @return {Promise} The claims
 */
SingleSignOn.prototype.checkToken = async function(token, nonce)
{
    var parts = String(token || '').split('.'), header, claims, algorithm, options, now;

    if (parts.length !== 3) { throw new Error('No ID token: is the "openid" scope allowed?'); }

    header    = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    claims    = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    algorithm = Object.prototype.hasOwnProperty.call(this.algorithms, header.alg) ? this.algorithms[header.alg] : null;

    if (!algorithm) { throw new Error('ID token signed with "' + header.alg + '": set the provider to RS256'); }

    options = {key: await this.getKeyFor(header)};

    if (algorithm.kty === 'EC') {
        options.dsaEncoding = 'ieee-p1363';
    } else if (algorithm.pss) {
        options.padding    = crypto.constants.RSA_PKCS1_PSS_PADDING;
        options.saltLength = algorithm.pss;
    }

    if (!crypto.verify(algorithm.hash, Buffer.from(parts[0] + '.' + parts[1]), options, Buffer.from(parts[2], 'base64url'))) {
        throw new Error('ID token with a wrong signature');
    }

    now = Date.now() / 1000;

    if (claims.iss !== this.issuer) { throw new Error('ID token from another issuer'); }
    if ([].concat(claims.aud).indexOf(this.clientId) < 0) { throw new Error('ID token for another application'); }
    if ((Array.isArray(claims.aud) && claims.aud.length > 1 || claims.azp) && claims.azp !== this.clientId) { throw new Error('ID token for another party'); }
    if (typeof(claims.exp) !== 'number' || claims.exp < now - this.leeway) { throw new Error('ID token expired: check the server\'s clock'); }
    if (typeof(claims.iat) === 'number' && claims.iat > now + this.leeway) { throw new Error('ID token from the future: check the server\'s clock'); }
    if (claims.nonce !== nonce) { throw new Error('ID token from another sign-in'); }
    if (typeof(claims.sub) !== 'string' || !claims.sub) { throw new Error('ID token without a subject'); }

    return claims;
};

/**
 * More about the person, for providers that keep names out of the ID token
 *
 * @param {String} accessToken
 * @param {String} subject
 *
 * @return {Promise} null if there is nothing to get
 */
SingleSignOn.prototype.getUserInfo = async function(accessToken, subject)
{
    var provider = await this.getProvider(), info;

    if (!provider.userinfo_endpoint || !accessToken) { return null; }

    try {
        info = await this.request(provider.userinfo_endpoint, {headers: {Authorization: 'Bearer ' + accessToken, Accept: 'application/json'}});
    } catch (error) {
        console.error('Sign-in: no user info.', error.message);
        return null;
    }

    return info.sub === subject ? info : null;
};

/**
 * The name to show for someone. Never the email address: only what comes before the @.
 *
 * @param {Object} claims
 *
 * @return {String|null}
 */
SingleSignOn.prototype.findName = function(claims)
{
    var names = (this.nameClaim ? [this.nameClaim] : []).concat(['name', 'preferred_username', 'nickname', 'given_name', 'upn', 'unique_name', 'email']);

    for (var name, i = 0; i < names.length; i++) {
        name = claims[names[i]];

        if (typeof(name) === 'string') {
            // eslint-disable-next-line no-control-regex
            name = name.replace(/@.*$/, '').replace(/^.*\\/, '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().substr(0, 40);

            if (name) { return name; }
        }
    }

    return null;
};

/**
 * The permanent id of a person: the provider's own id for them, scrambled. Names and emails change, this doesn't.
 *
 * @param {String} subject
 *
 * @return {String}
 */
SingleSignOn.prototype.getKey = function(subject)
{
    return crypto.createHash('sha256').update(JSON.stringify([this.issuer, subject])).digest('hex').substr(0, 32);
};

/**
 * Add the sign-in pages to the web server
 *
 * @param {Object} app
 */
SingleSignOn.prototype.attach = function(app)
{
    var sso = this;

    app.get('/auth/login', async function (request, response) {
        // Sign in on the public address (the cookies belong to it), even if the game was opened by IP or plain http
        var elsewhere = request.headers.host !== new URL(sso.publicUrl).host ||
                (sso.secure && request.headers['x-forwarded-proto'] === 'http'),
            login;

        response.set('Cache-Control', 'no-store');

        if (elsewhere && !request.query.moved) {
            return response.redirect(sso.publicUrl + '/auth/login?moved=1&returnTo=' + encodeURIComponent(sso.cleanReturn(request.query.returnTo)));
        }

        try {
            login = await sso.start(request.query.returnTo);
        } catch (error) {
            return sso.fail(response, error);
        }

        response.cookie(sso.loginCookie, login.cookie, sso.getCookieOptions(sso.loginTime));
        response.redirect(login.url);
    });

    app.get('/auth/callback', async function (request, response) {
        var result;

        response.set('Cache-Control', 'no-store');
        response.clearCookie(sso.loginCookie, {path: '/'});

        try {
            result = await sso.finish(request.query, sso.getCookie(request, sso.loginCookie));
        } catch (error) {
            return sso.fail(response, error);
        }

        response.cookie(sso.sessionCookie, sso.seal('session', result.account, sso.sessionTime), sso.getCookieOptions(sso.sessionTime));
        response.redirect(sso.publicUrl + '/#' + result.returnTo);
    });

    app.post('/auth/logout', function (request, response) {
        response.clearCookie(sso.sessionCookie, {path: '/'});
        response.json({success: true});
    });
};

/**
 * Sign-in did not work: details for the server log, a simple page for the player
 *
 * @param {Object} response
 * @param {Error} error
 */
SingleSignOn.prototype.fail = function(response, error)
{
    console.error('Sign-in failed: %s', error.message);

    response.status(502).type('html').send(
        '<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Konec Hry</title>' +
        '<body style="font-family:sans-serif;text-align:center;padding:60px 20px"><h1>Sign-in didn\'t work</h1>' +
        '<p>The reason is in the server log. You can still play without signing in.</p>' +
        '<p><a href="/auth/login">Try again</a> &middot; <a href="/">Back to the game</a></p>'
    );
};
