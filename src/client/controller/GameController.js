/**
 * Game Controller
 *
 * @param {Object} $scope
 * @param {Object} $routeParams
 * @param {SocketClient} client
 * @param {GameRepository} repository
 * @param {Chat} chat
 * @param {Radio} radio
 */
function GameController($scope, $routeParams, $location, client, repository, chat, radio, sound, profile)
{
    AbstractController.call(this, $scope);

    document.body.classList.add('game-mode');

    this.$location       = $location;
    this.client          = client;
    this.repository      = repository;
    this.radio           = radio;
    this.chat            = chat;
    this.sound           = sound;
    this.profile         = profile;
    this.room            = null;
    this.game            = null;
    this.assetsLoaded    = false;
    this.setup           = false;
    this.spectateMessage = null;
    this.closed          = false;

    // Binding
    this.checkReady   = this.checkReady.bind(this);
    this.onMove       = this.onMove.bind(this);
    this.onJump       = this.onJump.bind(this);
    this.onSpectate   = this.onSpectate.bind(this);
    this.onUnload     = this.onUnload.bind(this);
    this.onExit       = this.onExit.bind(this);
    this.onFirstRound = this.onFirstRound.bind(this);
    this.backToRoom   = this.backToRoom.bind(this);
    this.onAvatarJoin = this.onAvatarJoin.bind(this);
    this.onAvatarBack = this.onAvatarBack.bind(this);
    this.onMaster     = this.onMaster.bind(this);
    this.onJoinRequest = this.onJoinRequest.bind(this);
    this.onJoinClose  = this.onJoinClose.bind(this);
    this.onJoinAnswer = this.onJoinAnswer.bind(this);
    this.onEnd        = this.onEnd.bind(this);
    this.onClosed     = this.onClosed.bind(this);
    this.askToJoin    = this.askToJoin.bind(this);
    this.answerJoin   = this.answerJoin.bind(this);
    this.stopGame     = this.stopGame.bind(this);

    // Hydrate scope:
    this.$scope.radio           = this.radio;
    this.$scope.sound           = this.sound;
    this.$scope.backToRoom      = this.backToRoom;
    this.$scope.toggleSound     = this.sound.toggle;
    this.$scope.toggleRadio     = this.radio.toggle;
    this.$scope.avatars         = null;
    this.$scope.spectating      = false;
    this.$scope.$parent.profile = false;
    this.$scope.master          = false;
    this.$scope.joinRequests    = [];
    this.$scope.join            = {state: null, error: null};
    this.$scope.host            = {confirmStop: false};
    this.$scope.askToJoin       = this.askToJoin;
    this.$scope.answerJoin      = this.answerJoin;
    this.$scope.stopGame        = this.stopGame;

    var name = decodeURIComponent($routeParams.name);

    this.repository.start();

    if (!this.repository.game || this.repository.game.name !== name) {
        this.$location.path('/room/' + encodeURIComponent(name));
    } else {
        this.loadGame(this.repository.game);
    }
}

GameController.prototype = Object.create(AbstractController.prototype);
GameController.prototype.constructor = GameController;

/**
 * Confirmation message
 *
 * @type {String}
 */
GameController.prototype.confirmation = 'Are you sure you want to leave the game?';

/**
 * Attach socket Events
 */
GameController.prototype.attachEvents = function()
{
    // Close on end?
    this.repository.on('spectate', this.onSpectate);
    this.repository.on('max-score', this.digestScope);
    this.repository.on('game:join', this.onAvatarJoin);
    this.repository.on('game:return', this.onAvatarBack);
    this.repository.on('end', this.onEnd);
    this.repository.parent.on('room:closed', this.onClosed);
    this.repository.parent.on('room:master', this.onMaster);
    this.repository.parent.on('player:held', this.requestDigestScope);
    this.repository.parent.on('join:request', this.onJoinRequest);
    this.repository.parent.on('join:close', this.onJoinClose);
    this.repository.parent.on('join:answer', this.onJoinAnswer);
};

/**
 * Attach socket Events
 */
GameController.prototype.detachEvents = function()
{
    this.repository.off('spectate', this.onSpectate);
    this.repository.off('max-score', this.digestScope);
    this.repository.off('game:join', this.onAvatarJoin);
    this.repository.off('game:return', this.onAvatarBack);
    this.repository.off('end', this.onEnd);
    this.repository.parent.off('room:closed', this.onClosed);
    this.repository.parent.off('room:master', this.onMaster);
    this.repository.parent.off('player:held', this.requestDigestScope);
    this.repository.parent.off('join:request', this.onJoinRequest);
    this.repository.parent.off('join:close', this.onJoinClose);
    this.repository.parent.off('join:answer', this.onJoinAnswer);
};

/**
 * Load game
 */
GameController.prototype.loadGame = function(game)
{
    this.offUnload        = this.$scope.$on('$locationChangeStart', this.onUnload);
    this.offDestroy       = this.$scope.$on('$destroy', this.onExit);
    window.onbeforeunload = this.onUnload;

    this.game = game;
    this.room = game.room;

    this.game.loadDOM();
    this.game.bonusManager.on('load', this.checkReady);

    gamepadListener.stop();

    for (var i = this.game.avatars.items.length - 1; i >= 0; i--) {
        this.bindInput(this.game.avatars.items[i]);
    }

    this.radio.setActive(true);

    // Hydrate scope:
    this.$scope.game    = this.game;
    this.$scope.avatars = this.game.avatars.items;
    this.$scope.master  = this.repository.parent.amIMaster() ? true : false;

    this.attachEvents();

    this.repository.on('round:new', this.onFirstRound);

    this.setup = true;
    this.checkReady();
};

/**
 * Listen to a local curve's keys
 *
 * @param {Avatar} avatar
 */
GameController.prototype.bindInput = function(avatar)
{
    if (avatar.local && avatar.input && !avatar.inputBound) {
        avatar.inputBound = true;
        avatar.input.on('move', this.onMove);
        avatar.input.on('jump', this.onJump);

        if (avatar.input.useGamepad()) {
            gamepadListener.start();
        }
    }
};

/**
 * On a new curve in the game (someone the host let in)
 *
 * @param {Event} e
 */
GameController.prototype.onAvatarJoin = function(e)
{
    var avatar = e.detail.avatar;

    if (avatar.local) {
        this.bindInput(avatar);
        this.$scope.spectating = false;
        this.$scope.join.state = null;
        this.$scope.join.error = null;
    }

    this.digestScope();
};

/**
 * On a curve back in the game
 *
 * @param {Event} e
 */
GameController.prototype.onAvatarBack = function(e)
{
    this.digestScope();
};

/**
 * On host change
 */
GameController.prototype.onMaster = function()
{
    this.$scope.master = this.repository.parent.amIMaster() ? true : false;

    if (!this.$scope.master) {
        this.$scope.joinRequests.length = 0;
    }

    this.digestScope();
};

/**
 * On someone asking to join (we are the host)
 *
 * @param {Event} e
 */
GameController.prototype.onJoinRequest = function(e)
{
    var request = e.detail;

    for (var i = this.$scope.joinRequests.length - 1; i >= 0; i--) {
        if (this.$scope.joinRequests[i].id === request.id) { return; }
    }

    this.$scope.joinRequests.push(request);
    this.sound.play('death');
    this.digestScope();
};

/**
 * On a join request answered or dropped
 *
 * @param {Event} e
 */
GameController.prototype.onJoinClose = function(e)
{
    for (var i = this.$scope.joinRequests.length - 1; i >= 0; i--) {
        if (this.$scope.joinRequests[i].id === e.detail.id) {
            this.$scope.joinRequests.splice(i, 1);
        }
    }

    this.digestScope();
};

/**
 * On the host's answer to our request
 *
 * @param {Event} e
 */
GameController.prototype.onJoinAnswer = function(e)
{
    if (e.detail.accepted) {
        this.$scope.join.state = 'accepted';
        this.$scope.join.error = null;
    } else {
        this.$scope.join.state = null;
        this.$scope.join.error = e.detail.error;
    }

    this.digestScope();
};

/**
 * Ask the host to let us play
 */
GameController.prototype.askToJoin = function()
{
    var controller = this,
        join = this.$scope.join;

    if (join.state) { return; }

    join.state = 'pending';
    join.error = null;

    this.repository.parent.askToJoin(this.profile.name, this.profile.color, function (result) {
        if (!result.success) {
            join.state = null;
            join.error = result.error || 'Could not ask to join.';
        } else if (!result.pending) {
            join.state = 'accepted';
        }

        controller.digestScope();
    });
};

/**
 * Let someone in, or not (host)
 *
 * @param {Object} request
 * @param {Boolean} accept
 */
GameController.prototype.answerJoin = function(request, accept)
{
    this.repository.parent.answerJoin(request.id, accept);
    this.onJoinClose({detail: {id: request.id}});
};

/**
 * Stop the game for everyone (host)
 */
GameController.prototype.stopGame = function()
{
    this.$scope.host.confirmStop = false;
    this.repository.parent.stopGame();
};

/**
 * On game end: when the host stopped it, everyone goes straight back to the room
 *
 * @param {Event} e
 */
GameController.prototype.onEnd = function(e)
{
    this.$scope.joinRequests.length = 0;
    this.$scope.join.state = null;

    if (e.detail && e.detail.stopped) {
        // After the other end listeners: leaving the page takes them off
        setTimeout(function () {
            this.backToRoom();
            this.applyScope();
        }.bind(this), 0);
    } else {
        this.digestScope();
    }
};

/**
 * On the room closed: leave without asking (CurvytronController sends us home)
 */
GameController.prototype.onClosed = function()
{
    this.closed = true;
};

/**
 * Check loading is done
 */
GameController.prototype.checkReady = function()
{
    if (this.game.bonusManager.loaded && this.setup) {
        this.game.bonusManager.off('load', this.checkReady);
        this.client.addEvent('ready');
    }
};

/**
 * Clear waiting list on first round
 *
 * @param {Event} e
 */
GameController.prototype.onFirstRound = function(e)
{
    setTimeout(function () { this.repository.off('round:new', this.onFirstRound); }.bind(this), 0);
    this.digestScope();
};

/**
 * On move
 *
 * @param {Event} e
 */
GameController.prototype.onMove = function(e)
{
    this.client.addEvent('player:move', {avatar: e.detail.avatar.id, move: e.detail.move ? e.detail.move : 0});
};

/**
 * On jump (left and right pressed together, used by the Jump experiment)
 *
 * @param {Event} e
 */
GameController.prototype.onJump = function(e)
{
    this.client.addEvent('player:jump', {avatar: e.detail.avatar.id});
};

/**
 * On spectate
 */
GameController.prototype.onSpectate = function(e)
{
    // Back after leaving or losing the connection: we are playing, not watching
    this.$scope.spectating = !(e.detail && e.detail.playing);
    this.digestScope();
};

/**
 * Leave room
 */
GameController.prototype.onExit = function()
{
    if ((this.room && this.$location.path() !== this.room.getUrl()) || (this.game && this.game.started)) {
        this.repository.parent.leave();
        this.chat.clear();
    }

    window.onbeforeunload = null;

    this.sound.stop('win');
    this.offUnload();
    this.offDestroy();
    this.close();
};

/**
 * On unload
 *
 * @param {Event} e
 *
 * @return {String}
 */
GameController.prototype.onUnload = function(e)
{
    if (this.needConfirmation()) {
        if (e.type === 'beforeunload') {
            return this.confirmation;
        } else if (!confirm(this.confirmation)) {
            return e.preventDefault();
        }
    }
};

/**
 * Do we need confirmation before leaving?
 *
 * @return {Boolean}
 */
GameController.prototype.needConfirmation = function()
{
    return !this.closed && !this.$scope.spectating && this.game.started;
};

/**
 * Close game
 */
GameController.prototype.close = function()
{
    if (this.game) {
        this.detachEvents();

        var avatars = this.game.avatars.filter(function () { return this.input; }).items;

        for (var i = avatars.length - 1; i >= 0; i--) {
            avatars[i].input.off('move', this.onMove);
            avatars[i].input.off('jump', this.onJump);
            avatars[i].inputBound = false;
        }

        delete this.game;
    }
};

/**
 * Go back to the room
 */
GameController.prototype.backToRoom = function()
{
    if (!this.room || this.closed) { return; }

    this.$location.path(this.room.getUrl());

    if (!this.room.config.open) {
        this.$location.search('password', this.room.config.password);
    }
};
