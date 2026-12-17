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
    this.retry         = null;
    this.attempts      = 0;

    // Hydrate scope
    this.$scope.status  = 'connecting';
    this.$scope.reload  = this.reload;
    this.$scope.profile = false;

    this.client.on('connected', this.onConnect);
    this.client.on('disconnected', this.onDisconnect);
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
