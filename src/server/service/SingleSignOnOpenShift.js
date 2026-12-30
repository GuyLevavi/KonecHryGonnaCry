/**
 * Sign-in with the login of the OpenShift cluster the game runs on.
 *
 * OpenShift's login is OAuth 2 without the OpenID Connect part: no ID token, so the cluster's API says
 * who signed in. The game's own service account is the OAuth client, so nobody has to register anything.
 * https://docs.redhat.com/en/documentation/openshift_container_platform/4.18/html/authentication_and_authorization/using-service-accounts-as-oauth-client
 *
 * @param {Object} config {publicUrl, serviceAccount, namespace, api, directory}
 * @param {Buffer} secret
 * @param {Function} fetcher
 */
function SingleSignOnOpenShift(config, secret, fetcher)
{
    var directory = config.directory || this.directory,
        namespace = config.namespace || fs.readFileSync(path.join(directory, 'namespace'), 'utf8').trim();

    SingleSignOn.call(this, {
        issuer: config.api || this.api,
        clientId: 'system:serviceaccount:' + namespace + ':' + (config.serviceAccount || this.serviceAccount),
        publicUrl: config.publicUrl,
        scopes: 'user:info'
    }, secret, fetcher);

    this.tokenFile = path.join(directory, 'token');
}

SingleSignOnOpenShift.prototype = Object.create(SingleSignOn.prototype);
SingleSignOnOpenShift.prototype.constructor = SingleSignOnOpenShift;

/**
 * Where OpenShift puts the service account's files in every pod
 *
 * @type {String}
 */
SingleSignOnOpenShift.prototype.directory = '/var/run/secrets/kubernetes.io/serviceaccount';

/**
 * The cluster's API, from inside a pod
 *
 * @type {String}
 */
SingleSignOnOpenShift.prototype.api = 'https://kubernetes.default.svc';

/**
 * Name of the service account (deploy/openshift/sso)
 *
 * @type {String}
 */
SingleSignOnOpenShift.prototype.serviceAccount = 'konec-hry';

/**
 * Where to log in and get tokens
 *
 * @return {Promise}
 */
SingleSignOnOpenShift.prototype.getProvider = async function()
{
    if (!this.provider || Date.now() - this.providerTime > this.providerCache) {
        var provider = await this.request(this.issuer + '/.well-known/oauth-authorization-server');

        this.provider = {
            authorization_endpoint: provider.authorization_endpoint,
            token_endpoint: provider.token_endpoint,
            token_endpoint_auth_methods_supported: ['client_secret_post']
        };
        this.providerTime = Date.now();
    }

    return this.provider;
};

/**
 * The service account's token. OpenShift renews the file, so it is read every time.
 *
 * @return {String}
 */
SingleSignOnOpenShift.prototype.getClientSecret = function()
{
    return fs.readFileSync(this.tokenFile, 'utf8').trim();
};

/**
 * Ask the cluster who signed in. The token is only good for that ("user:info") and is not kept.
 *
 * @param {Object} tokens
 *
 * @return {Promise}
 */
SingleSignOnOpenShift.prototype.getPerson = async function(tokens)
{
    var user = await this.request(this.issuer + '/apis/user.openshift.io/v1/users/~', {
            headers: {Authorization: 'Bearer ' + tokens.access_token, Accept: 'application/json'}
        }),
        name = user.metadata ? user.metadata.name : null;

    if (typeof(name) !== 'string' || !name) {
        throw new Error('OpenShift did not say who signed in');
    }

    return {subject: name, name: this.findName({name: user.fullName, preferred_username: name})};
};
