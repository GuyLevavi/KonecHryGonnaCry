/**
 * Account: who is signed in (nobody has to be)
 */
function Account()
{
    EventEmitter.call(this);

    this.enabled = false;
    this.account = null;

    this.signOut = this.signOut.bind(this);

    this.load();
}

Account.prototype = Object.create(EventEmitter.prototype);
Account.prototype.constructor = Account;

/**
 * Ask the server who we are
 */
Account.prototype.load = function()
{
    var service = this;

    fetch('/auth/me')
        .then(function (response) { return response.json(); })
        .then(function (data) {
            service.enabled = data.enabled;
            service.account = data.account;
            service.emit('change');
        })
        .catch(function (error) { console.error('Could not load the account: %s', error); });
};

/**
 * Our rating after a ranked match
 *
 * @param {Object} account
 */
Account.prototype.update = function(account)
{
    this.account = account;
    this.emit('change');
};

/**
 * Where to sign in, and come back to this page
 *
 * @return {String}
 */
Account.prototype.getSignInUrl = function()
{
    return '/auth/login?returnTo=' + encodeURIComponent(window.location.hash.substr(1) || '/');
};

/**
 * Sign out of the game
 */
Account.prototype.signOut = function()
{
    fetch('/auth/logout', {method: 'POST'}).then(function () {
        window.onbeforeunload = null;
        window.location.reload();
    });
};
