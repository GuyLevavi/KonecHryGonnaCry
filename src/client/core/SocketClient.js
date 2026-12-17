/**
 * SocketClient
 */
function SocketClient()
{
    this.id        = null;
    this.connected = false;
    this.token     = this.getToken();

    this.onError      = this.onError.bind(this);
    this.onOpen       = this.onOpen.bind(this);
    this.onConnection = this.onConnection.bind(this);

    var Socket = window.MozWebSocket || window.WebSocket;

    var protocol = 'ws://';
    if(location.protocol === 'https:') {
        protocol = 'wss://';
    }

    BaseSocketClient.call(this, new Socket(protocol + document.location.host + document.location.pathname, ['websocket']));

    this.socket.addEventListener('open', this.onOpen);
    this.socket.addEventListener('error', this.onError);
    this.socket.addEventListener('close', this.onClose);
}

SocketClient.prototype = Object.create(BaseSocketClient.prototype);
SocketClient.prototype.constructor = SocketClient;

/**
 * Local storage key for the browser token
 *
 * @type {String}
 */
SocketClient.prototype.tokenKey = 'KONEC_TOKEN';

/**
 * This browser's token: the server gives your players back with it when you return to a room
 *
 * @return {String}
 */
SocketClient.prototype.getToken = function()
{
    var token;

    try {
        token = window.localStorage.getItem(this.tokenKey);
    } catch (error) {
        token = null;
    }

    if (!token || !/^[A-Za-z0-9_-]{8,64}$/.test(token)) {
        token = '';

        for (var i = 0; i < 24; i++) {
            token += 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.charAt(Math.floor(Math.random() * 62));
        }

        try {
            window.localStorage.setItem(this.tokenKey, token);
        } catch (error) {
            // Private mode: the token lasts as long as the page
        }
    }

    return token;
};

/**
 * Get the server's socket URL
 *
 * @return {String}
 */
SocketClient.prototype.getUrl = function()
{
    return (location.protocol === 'https:' ? 'wss://' : 'ws://') + document.location.host + document.location.pathname;
};

/**
 * On socket connection
 *
 * @param {Socket} socket
 */
SocketClient.prototype.onOpen = function(e)
{
    console.info('Socket open.');
    this.addEvent('whoami', null, this.onConnection);
};

/**
 * On open
 *
 * @param {Event} e
 */
SocketClient.prototype.onConnection = function(id)
{
    console.info('Connected with id "%s".', id);

    this.id        = id;
    this.connected = true;

    this.start();
    this.emit('connected');
};

/**
 * On open
 *
 * @param {Event} e
 */
SocketClient.prototype.onClose = function(e)
{
    console.info('Disconnected.');

    this.connected = false;
    this.id        = null;

    this.stop();

    this.emit('disconnected');
};

/**
 * On error
 *
 * @param {Event} e
 */
SocketClient.prototype.onError = function (e)
{
    console.error(e);

    if (!this.connected) {
        this.onClose();
    }
};
