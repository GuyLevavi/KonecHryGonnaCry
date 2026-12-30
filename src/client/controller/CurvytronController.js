/**
 * Curvytron Controller
 *
 * @param {Object} $scope
 * @param {Object} $window
 * @param {Object} $location
 * @param {Profile} profile
 * @param {Analyser} analyser
 * @param {ActivityWatcher} watcher
 */
function CurvytronController($scope, $window, $location, profile, analyser, watcher, client)
{
    AbstractController.call(this, $scope);

    this.$window       = $window;
    this.$location     = $location;
    this.analyser      = analyser;
    this.watcher       = watcher;
    this.client        = client;

    // Bind
    this.onConnect     = this.onConnect.bind(this);
    this.onDisconnect  = this.onDisconnect.bind(this);
    this.reload        = this.reload.bind(this);
    this.tryReconnect  = this.tryReconnect.bind(this);
    this.onRoomClosed  = this.onRoomClosed.bind(this);
    this.onRoomIdle    = this.onRoomIdle.bind(this);
    this.setNotice     = this.setNotice.bind(this);
    this.onLocation    = this.onLocation.bind(this);
    this.retry         = null;
    this.attempts      = 0;

    // Hydrate scope
    this.$scope.status  = 'connecting';
    this.$scope.reload  = this.reload;
    this.$scope.profile = false;
    this.$scope.idle    = false;
    this.$scope.notice  = {text: null};

    this.$scope.$on('notice', this.setNotice);
    this.$scope.$on('$locationChangeSuccess', this.onLocation);
    this.client.on('connected', this.onConnect);
    this.client.on('disconnected', this.onDisconnect);
    this.client.on('room:closed', this.onRoomClosed);
    this.client.on('room:idle', this.onRoomIdle);
}

CurvytronController.prototype = Object.create(AbstractController.prototype);
CurvytronController.prototype.constructor = CurvytronController;

/**
 * On connect
 *
 * @param {Event} e
 */
CurvytronController.prototype.onConnect = function(e)
{
    this.$scope.status  = 'online';
    this.$scope.profile = true;
    this.digestScope();
};

/**
 * On the room we are in closed: go home, and say why
 *
 * @param {Event} e
 */
CurvytronController.prototype.onRoomClosed = function(e)
{
    var name = e.detail.name;

    this.$scope.idle = false;

    if (e.detail.reason === 'idle') {
        this.$scope.notice.text = 'The room "' + name + '" closed because everyone was away.';
    } else if (e.detail.by !== this.client.id) {
        this.$scope.notice.text = 'The host closed the room "' + name + '".';
    }

    // The room and game pages hear about it too: move once they all have
    setTimeout(function () {
        this.$location.path('/').search('password', null);
        this.applyScope();
    }.bind(this), 0);
};

/**
 * On every player away, or somebody back
 *
 * @param {Event} e
 */
CurvytronController.prototype.onRoomIdle = function(e)
{
    this.$scope.idle = e.detail.closesIn !== null;
    this.digestScope();
};

/**
 * Show a message at the top of the page
 *
 * @param {Event} e
 * @param {String} text
 */
CurvytronController.prototype.setNotice = function(e, text)
{
    this.$scope.notice.text = text;
};

/**
 * On page change: messages about a room don't follow into the next one
 */
CurvytronController.prototype.onLocation = function()
{
    if (this.$location.path().indexOf('/room/') === 0) {
        this.$scope.notice.text = null;
    } else if (this.$location.path().indexOf('/game/') !== 0) {
        this.$scope.idle = false;
    }
};

/**
 * On disconnect
 *
 * @param {Event} e
 */
CurvytronController.prototype.onDisconnect = function(e)
{
    document.body.classList.remove('game-mode');
    this.$scope.status = 'disconnected';
    this.digestScope();
    this.scheduleReconnect();
};

/**
 * Try to reach the server again in a moment
 */
CurvytronController.prototype.scheduleReconnect = function()
{
    if (!this.retry) {
        // 1 s, 2 s, 3 s... up to 5 s between tries
        this.retry = setTimeout(this.tryReconnect, Math.min(5000, 1000 * (this.attempts + 1)));
    }
};

/**
 * Open a test socket: once the server answers, reload the page where it is.
 * Joining the room again gives you your players back, even in the middle of a game.
 */
CurvytronController.prototype.tryReconnect = function()
{
    var controller = this,
        Socket = window.MozWebSocket || window.WebSocket,
        socket;

    this.retry = null;
    this.attempts++;

    try {
        socket = new Socket(this.client.getUrl(), ['websocket']);
    } catch (error) {
        return this.scheduleReconnect();
    }

    socket.onopen = function () {
        socket.onclose = null;
        socket.close();
        controller.reload();
    };

    socket.onclose = function () {
        controller.scheduleReconnect();
    };
};

/**
 * Reload where we are (the room, or the game: it sends you to its room first)
 */
CurvytronController.prototype.reload = function()
{
    window.onbeforeunload = null;
    this.$window.location.reload();
};
