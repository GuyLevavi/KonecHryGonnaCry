/**
 * Game Controller
 */
function GameController(game)
{
    var controller = this;

    this.game        = game;
    this.clients     = new Collection();
    this.socketGroup = new SocketGroup(this.clients);
    this.compressor  = new Compressor();
    this.waiting     = null;

    this.onGameStart   = this.onGameStart.bind(this);
    this.onGameStop    = this.onGameStop.bind(this);
    this.onDie         = this.onDie.bind(this);
    this.onPosition    = this.onPosition.bind(this);
    this.onAngle       = this.onAngle.bind(this);
    this.onPoint       = this.onPoint.bind(this);
    this.onScore       = this.onScore.bind(this);
    this.onRoundScore  = this.onRoundScore.bind(this);
    this.onProperty    = this.onProperty.bind(this);
    this.onBonusStack  = this.onBonusStack.bind(this);
    this.onBonusPop    = this.onBonusPop.bind(this);
    this.onBonusClear  = this.onBonusClear.bind(this);
    this.onRoundNew    = this.onRoundNew.bind(this);
    this.onRoundEnd    = this.onRoundEnd.bind(this);
    this.onPlayerLeave = this.onPlayerLeave.bind(this);
    this.onPlayerReturn = this.onPlayerReturn.bind(this);
    this.onClear       = this.onClear.bind(this);
    this.onBorderless  = this.onBorderless.bind(this);
    this.onMaxScore    = this.onMaxScore.bind(this);
    this.onZone        = this.onZone.bind(this);
    this.onMode        = this.onMode.bind(this);
    this.onBlast       = this.onBlast.bind(this);
    this.onExperiment  = this.onExperiment.bind(this);
    this.onRankedResult = this.onRankedResult.bind(this);
    this.onEnd         = this.onEnd.bind(this);
    this.stopWaiting   = this.stopWaiting.bind(this);

    this.callbacks = {
        onReady: function () { controller.onReady(this); },
        onMove: function (data) { controller.onMove(this, data); },
        onJump: function (data) { controller.onJump(this, data); }
    };

    this.loadGame();
}

/**
 * Waiting time
 *
 * @type {Number}
 */
GameController.prototype.waitingTime = 30000;

/**
 * Load game
 */
GameController.prototype.loadGame = function()
{
    this.game.on('game:start', this.onGameStart);
    this.game.on('game:stop', this.onGameStop);
    this.game.on('ranked:result', this.onRankedResult);
    this.game.on('end', this.onEnd);
    this.game.on('clear', this.onClear);
    this.game.on('player:leave', this.onPlayerLeave);
    this.game.on('player:return', this.onPlayerReturn);
    this.game.on('round:new', this.onRoundNew);
    this.game.on('round:end', this.onRoundEnd);
    this.game.on('borderless', this.onBorderless);
    this.game.on('max-score', this.onMaxScore);
    this.game.on('zone', this.onZone);
    this.game.on('mode', this.onMode);
    this.game.on('blast', this.onBlast);
    this.game.on('experiment', this.onExperiment);
    this.game.bonusManager.on('bonus:pop', this.onBonusPop);
    this.game.bonusManager.on('bonus:clear', this.onBonusClear);

    for (var i = this.game.room.controller.clients.items.length - 1; i >= 0; i--) {
        this.attach(this.game.room.controller.clients.items[i]);
    }

    this.waiting = setTimeout(this.stopWaiting, this.waitingTime);
};

/**
 * Remove game
 *
 * @param {Game} game
 */
GameController.prototype.unloadGame = function()
{
    this.game.removeListener('game:start', this.onGameStart);
    this.game.removeListener('game:stop', this.onGameStop);
    this.game.removeListener('ranked:result', this.onRankedResult);
    this.game.removeListener('end', this.onEnd);
    this.game.removeListener('clear', this.onClear);
    this.game.removeListener('player:leave', this.onPlayerLeave);
    this.game.removeListener('player:return', this.onPlayerReturn);
    this.game.removeListener('round:new', this.onRoundNew);
    this.game.removeListener('round:end', this.onRoundEnd);
    this.game.removeListener('borderless', this.onBorderless);
    this.game.removeListener('max-score', this.onMaxScore);
    this.game.removeListener('zone', this.onZone);
    this.game.removeListener('mode', this.onMode);
    this.game.removeListener('blast', this.onBlast);
    this.game.removeListener('experiment', this.onExperiment);
    this.game.bonusManager.removeListener('bonus:pop', this.onBonusPop);
    this.game.bonusManager.removeListener('bonus:clear', this.onBonusClear);

    for (var i = this.clients.items.length - 1; i >= 0; i--) {
        this.detach(this.clients.items[i]);
    }
};

/**
 * Attach events
 *
 * @param {SocketClient} client
 */
GameController.prototype.attach = function(client)
{
    if (this.clients.add(client)) {
        this.attachEvents(client);
        this.socketGroup.addEvent('game:spectators', this.countSpectators());
        client.pingLogger.start();
    }
};

/**
 * Attach events
 *
 * @param {SocketClient} client
 */
GameController.prototype.detach = function(client)
{
    this.detachEvents(client);

    if (this.clients.remove(client)) {
        for (var i = client.players.items.length - 1; i >= 0; i--) {
            if (client.players.items[i].avatar) {
                this.game.removeAvatar(client.players.items[i].avatar);
            }
        }
        this.socketGroup.addEvent('game:spectators', this.countSpectators());
        client.pingLogger.stop();
    }
};

/**
 * On player leave
 */
GameController.prototype.onPlayerLeave = function(data)
{
    this.socketGroup.addEvent('game:leave', data.player.id);

    // They were the last one still loading: the others can start
    if (this.waiting) {
        this.checkReady();
    }
};

/**
 * On player back in the game (after leaving or losing the connection)
 */
GameController.prototype.onPlayerReturn = function(data)
{
    this.socketGroup.addEvent('game:return', {avatar: data.player.id, score: data.player.avatar.score});
};

/**
 * On a new player in the game (the host let them in)
 *
 * @param {Avatar} avatar
 */
GameController.prototype.onAvatarJoin = function(avatar)
{
    this.socketGroup.addEvent('game:join', {avatar: avatar.id});
};

/**
 * Detach events
 *
 * @param {SocketClient} client
 */
GameController.prototype.attachEvents = function(client)
{
    client.on('ready', this.callbacks.onReady);

    if (!client.players.isEmpty()) {
        client.on('player:move', this.callbacks.onMove);
        client.on('player:jump', this.callbacks.onJump);
    }

    for (var avatar, i = client.players.items.length - 1; i >= 0; i--) {
        avatar = client.players.items[i].getAvatar();

        avatar.on('die', this.onDie);
        avatar.on('position', this.onPosition);
        avatar.on('angle', this.onAngle);
        avatar.on('point', this.onPoint);
        avatar.on('score', this.onScore);
        avatar.on('score:round', this.onRoundScore);
        avatar.on('property', this.onProperty);
        avatar.bonusStack.on('change', this.onBonusStack);
    }
};

/**
 * Detach events
 *
 * @param {SocketClient} client
 */
GameController.prototype.detachEvents = function(client)
{
    var avatar;

    client.removeListener('ready', this.callbacks.onReady);

    if (!client.players.isEmpty()) {
        client.removeListener('player:move', this.callbacks.onMove);
        client.removeListener('player:jump', this.callbacks.onJump);
    }

    for (var i = client.players.items.length - 1; i >= 0; i--) {
        avatar = client.players.items[i].avatar;

        if (avatar) {
            avatar.removeListener('die', this.onDie);
            avatar.removeListener('position', this.onPosition);
            avatar.removeListener('angle', this.onAngle);
            avatar.removeListener('point', this.onPoint);
            avatar.removeListener('score', this.onScore);
            avatar.removeListener('score:round', this.onRoundScore);
            avatar.removeListener('property', this.onProperty);
            avatar.bonusStack.removeListener('change', this.onBonusStack);
        }
    }
};

/**
 * Attach spectator
 *
 * @param {SocketClient} client
 */
GameController.prototype.attachSpectator = function(client)
{
    var properties = {
            angle: 'angle',
            radius: 'radius',
            color: 'color',
            printing: 'printing',
            hidden: 'hidden',
            inverse: 'inverse',
            square: 'square',
            tunnel: 'tunnel',
            score: 'score'
        },
        events = [['spectate', {
            inRound: this.game.inRound,
            rendered: this.game.rendered ? true : false,
            maxScore: this.game.maxScore,
            size: this.game.size,
            absent: []
        }]],
        avatar, data, bonus, i;

    for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.game.avatars.items[i];

        if (!avatar.present) {
            events[0][1].absent.push(avatar.id);
        }

        events.push(['position', [avatar.id, this.compressor.compress(avatar.x), this.compressor.compress(avatar.y)]]);

        for (var property in properties) {
            if (properties.hasOwnProperty(property)) {
                events.push(['property', {avatar: avatar.id, property: property, value: avatar[properties[property]]}]);
            }
        }

        if (!avatar.alive) {
            events.push(['die', {avatar: avatar.id}]);
        }

        events.push(['score', [avatar.id, avatar.score]]);
        events.push(['score:round', [avatar.id, avatar.roundScore]]);
    }

    if (this.game.inRound) {
        for (i = this.game.bonusManager.bonuses.items.length - 1; i >= 0; i--) {
            bonus = this.game.bonusManager.bonuses.items[i];
            events.push(['bonus:pop', [
                bonus.id,
                this.compressor.compress(bonus.x),
                this.compressor.compress(bonus.y),
                bonus.constructor.name
            ]]);
        }
    } else {
        this.socketGroup.addEvent('round:end', this.game.roundWinner ? this.game.roundWinner.id : null);
    }

    if (this.game.zone) {
        events.push(['zone', this.game.zone.serialize()]);
    }

    if (this.game.mode.getState()) {
        events.push(['mode', this.game.mode.getState()]);
    }

    if (this.game.inRound) {
        for (i = 0, data = this.game.experiments.getState(); i < data.length; i++) {
            events.push(['experiment', data[i]]);
        }
    }

    events.push(['game:spectators', this.countSpectators()]);

    client.addEvents(events);
};

/**
 * Count spectators
 *
 * @return {Number}
 */
GameController.prototype.countSpectators = function()
{
    return this.clients.filter(function () { return !this.isPlaying(); }).count();
};

/**
 * On game loaded
 *
 * @param {SocketClient} client
 */
GameController.prototype.onReady = function(client)
{
    if (this.game.started) {
        this.attachSpectator(client);
    } else {
        for (var avatar, i = client.players.items.length - 1; i >= 0; i--) {
            avatar = client.players.items[i].getAvatar();
            avatar.ready = true;
            this.socketGroup.addEvent('ready', avatar.id);
        }

        this.checkReady();
    }
};

/**
 * Check if all players are ready
 */
GameController.prototype.checkReady = function()
{
    if (!this.game.started && this.game.isReady() && !this.game.getPresentAvatars().isEmpty()) {
        this.waiting = clearTimeout(this.waiting);
        this.game.newRound();
    }
};

/**
 * Stop waiting for loading players
 */
GameController.prototype.stopWaiting = function()
{
    if (this.waiting) {
        this.waiting = clearTimeout(this.waiting);

        var avatars = this.game.getLoadingAvatars();

        for (var i = avatars.items.length - 1; i >= 0; i--) {
            this.detach(avatars.items[i].player.client);
        }

        this.checkReady();
    }
};

/**
 * On move
 *
 * @param {SocketClient} client
 * @param {Number} move
 */
GameController.prototype.onMove = function(client, data)
{
    var player = data ? client.players.getById(data.avatar) : null,
        // Left, right or nothing: no turning faster than everyone else
        move   = data && data.move > 0 ? 1 : (data && data.move < 0 ? -1 : 0);

    if (player && player.avatar) {
        player.avatar.steer(move);
        this.game.experiments.onMove(player.avatar, move);
    }
};

/**
 * On jump (Jump experiment: left and right pressed together)
 *
 * @param {SocketClient} client
 * @param {Object} data
 */
GameController.prototype.onJump = function(client, data)
{
    var player = data ? client.players.getById(data.avatar) : null;

    if (player && player.avatar) {
        this.game.experiments.jump(player.avatar);
    }
};

/**
 * On point
 *
 * @param {Object} data
 */
GameController.prototype.onPoint = function(data)
{
    if (data.important) {
        this.socketGroup.addEvent('point', data.avatar.id);
    }
};

/**
 * On position
 *
 * @param {Avatar} avatar
 */
GameController.prototype.onPosition = function(avatar)
{
    this.socketGroup.addEvent('position', [
        avatar.id,
        this.compressor.compress(avatar.x),
        this.compressor.compress(avatar.y)
    ]);
};

/**
 * On angle
 *
 * @param {Avatar} avatar
 */
GameController.prototype.onAngle = function(avatar)
{
    this.socketGroup.addEvent('angle', [
        avatar.id,
        this.compressor.compress(avatar.angle)
    ]);
};

/**
 * On die
 *
 * @param {Object} data
 */
GameController.prototype.onDie = function(data)
{
    this.socketGroup.addEvent('die', [
        data.avatar.id,
        data.killer ? data.killer.id : null,
        data.old,
        data.reason
    ]);
};

/**
 * On bonus pop
 *
 * @param {Bonus} bonus
 */
GameController.prototype.onBonusPop = function(bonus)
{
    this.socketGroup.addEvent('bonus:pop', [
        bonus.id,
        this.compressor.compress(bonus.x),
        this.compressor.compress(bonus.y),
        bonus.constructor.name
    ]);
};

/**
 * On bonus clear
 *
 * @param {Bonus} bonus
 */
GameController.prototype.onBonusClear = function(bonus)
{
    this.socketGroup.addEvent('bonus:clear', bonus.id);
};

/**
 * On score
 *
 * @param {Avatar} avatar
 */
GameController.prototype.onScore = function(avatar)
{
    this.socketGroup.addEvent('score', [avatar.id, avatar.score]);
};

/**
 * On round score
 *
 * @param {Avatar} avatar
 */
GameController.prototype.onRoundScore = function(avatar)
{
    this.socketGroup.addEvent('score:round', [avatar.id, avatar.roundScore]);
};

/**
 * On property
 *
 * @param {Object} data
 */
GameController.prototype.onProperty = function(data)
{
    this.socketGroup.addEvent('property', [
        data.avatar.id,
        data.property,
        data.value
    ]);
};

/**
 * On bonus stack add
 *
 * @param {Object} data
 */
GameController.prototype.onBonusStack = function(data)
{
    this.socketGroup.addEvent('bonus:stack', [
        data.avatar.id,
        data.method,
        data.bonus.id,
        data.bonus.constructor.name,
        data.bonus.duration
    ]);
};

// Game events:

/**
 * On game start
 *
 * @param {Object} data
 */
GameController.prototype.onGameStart = function(data)
{
    this.socketGroup.addEvent('game:start');
};

/**
 * On game stop
 *
 * @param {Object} data
 */
GameController.prototype.onGameStop = function(data)
{
    this.socketGroup.addEvent('game:stop');
};

/**
 * On round new
 *
 * @param {Object} data
 */
GameController.prototype.onRoundNew = function(data)
{
    this.socketGroup.addEvent('round:new');
};

/**
 * On round end
 *
 * @param {Object} data
 */
GameController.prototype.onRoundEnd = function(data)
{
    this.socketGroup.addEvent('round:end', data.winner ? data.winner.id : null);
};

/**
 * On clear
 *
 * @param {Object} data
 */
GameController.prototype.onClear = function(data)
{
    this.socketGroup.addEvent('clear');
};

/**
 * On borderless
 *
 * @param {Object} data
 */
GameController.prototype.onBorderless = function(data)
{
    this.socketGroup.addEvent('borderless', data);
};

/**
 * On goal moved (win by 2)
 *
 * @param {Number} maxScore
 */
GameController.prototype.onMaxScore = function(maxScore)
{
    this.socketGroup.addEvent('max-score', maxScore);
};

/**
 * On end
 *
 * @param {Object} data
 */
GameController.prototype.onZone = function(data)
{
    this.socketGroup.addEvent('zone', data);
};

/**
 * On game mode event
 *
 * @param {Object} data
 */
GameController.prototype.onMode = function(data)
{
    this.socketGroup.addEvent('mode', data);
};

/**
 * On experiment event
 *
 * @param {Object} data
 */
GameController.prototype.onExperiment = function(data)
{
    this.socketGroup.addEvent('experiment', data);
};

/**
 * On ratings after a ranked match (null: the match didn't count)
 *
 * @param {Array|null} data
 */
GameController.prototype.onRankedResult = function(data)
{
    this.socketGroup.addEvent('ranked:result', data);
};

/**
 * On blast
 *
 * @param {Array} data
 */
GameController.prototype.onBlast = function(data)
{
    this.socketGroup.addEvent('blast', [
        this.compressor.compress(data[0]),
        this.compressor.compress(data[1]),
        this.compressor.compress(data[2])
    ]);
};

/**
 * On end
 *
 * @param {Object} data
 */
GameController.prototype.onEnd = function(data)
{
    if (this.waiting) {
        this.waiting = clearTimeout(this.waiting);
    }

    this.socketGroup.addEvent('end', {
        stopped: this.game.stopped ? true : false,
        // Best first, when the score alone doesn't say it
        places: this.game.places || (this.game.gameWinner ? [this.game.gameWinner.id] : [])
    });
    this.unloadGame();
};
