/**
 * GameRepository
 *
 * @param {SocketClient} client
 * @param {RoomRepository} parent
 * @param {SoundManager} sound
 * @param {Profile} profile
 */
function GameRepository(client, parent, sound, profile)
{
    EventEmitter.call(this);

    this.client     = client;
    this.parent     = parent;
    this.sound      = sound;
    this.profile    = profile;
    this.compressor = new Compressor();
    this.game       = null;

    this.start        = this.start.bind(this);
    this.stop         = this.stop.bind(this);
    this.draw         = this.draw.bind(this);
    this.onGameStart  = this.onGameStart.bind(this);
    this.onGameStop   = this.onGameStop.bind(this);
    this.onBonusPop   = this.onBonusPop.bind(this);
    this.onBonusClear = this.onBonusClear.bind(this);
    this.onBonusStack = this.onBonusStack.bind(this);
    this.onPosition   = this.onPosition.bind(this);
    this.onAngle      = this.onAngle.bind(this);
    this.onPoint      = this.onPoint.bind(this);
    this.onDie        = this.onDie.bind(this);
    this.onProperty   = this.onProperty.bind(this);
    this.onRoundNew   = this.onRoundNew.bind(this);
    this.onRoundEnd   = this.onRoundEnd.bind(this);
    this.onClear      = this.onClear.bind(this);
    this.onBorderless = this.onBorderless.bind(this);
    this.onMaxScore   = this.onMaxScore.bind(this);
    this.onEnd        = this.onEnd.bind(this);
    this.onLeave      = this.onLeave.bind(this);
    this.onRankedResult = this.onRankedResult.bind(this);
    this.onJoin       = this.onJoin.bind(this);
    this.onReturn     = this.onReturn.bind(this);
    this.onSpectate   = this.onSpectate.bind(this);
    this.onZone       = this.onZone.bind(this);
    this.onMode       = this.onMode.bind(this);
    this.onBlast      = this.onBlast.bind(this);
    this.onExperiment = this.onExperiment.bind(this);
}

GameRepository.prototype = Object.create(EventEmitter.prototype);
GameRepository.prototype.constructor = GameRepository;

/**
 * Start
 */
GameRepository.prototype.start = function()
{
    if (this.parent.room) {
        this.game = this.parent.room.game;
        this.attachEvents();
        this.attachIdleEvents();
    }
};

/**
 * Pause
 */
GameRepository.prototype.stop = function()
{
    this.detachEvents();
    this.detachIdleEvents();
    this.game = null;
};

/**
 * Attach events
 */
GameRepository.prototype.attachEvents = function()
{
    this.client.on('game:start', this.onGameStart);
    this.client.on('game:stop', this.onGameStop);
    this.client.on('property', this.onProperty);
    this.client.on('position', this.onPosition);
    this.client.on('angle', this.onAngle);
    this.client.on('point', this.onPoint);
    this.client.on('die', this.onDie);
    this.client.on('bonus:pop', this.onBonusPop);
    this.client.on('bonus:clear', this.onBonusClear);
    this.client.on('bonus:stack', this.onBonusStack);
    this.client.on('round:new', this.onRoundNew);
    this.client.on('round:end', this.onRoundEnd);
    this.client.on('clear', this.onClear);
    this.client.on('borderless', this.onBorderless);
    this.client.on('max-score', this.onMaxScore);
    this.client.on('end', this.onEnd);
    this.client.on('ranked:result', this.onRankedResult);
    this.client.on('game:leave', this.onLeave);
    this.client.on('game:join', this.onJoin);
    this.client.on('game:return', this.onReturn);
    this.client.on('spectate', this.onSpectate);
    this.client.on('zone', this.onZone);
    this.client.on('mode', this.onMode);
    this.client.on('blast', this.onBlast);
    this.client.on('experiment', this.onExperiment);
};

/**
 * Attach events
 */
GameRepository.prototype.detachEvents = function()
{
    this.client.off('game:start', this.onGameStart);
    this.client.off('game:stop', this.onGameStop);
    this.client.off('property', this.onProperty);
    this.client.off('position', this.onPosition);
    this.client.off('angle', this.onAngle);
    this.client.off('point', this.onPoint);
    this.client.off('die', this.onDie);
    this.client.off('bonus:pop', this.onBonusPop);
    this.client.off('bonus:clear', this.onBonusClear);
    this.client.off('bonus:stack', this.onBonusStack);
    this.client.off('round:new', this.onRoundNew);
    this.client.off('round:end', this.onRoundEnd);
    this.client.off('clear', this.onClear);
    this.client.off('borderless', this.onBorderless);
    this.client.off('max-score', this.onMaxScore);
    this.client.off('end', this.onEnd);
    this.client.off('ranked:result', this.onRankedResult);
    this.client.off('game:leave', this.onLeave);
    this.client.off('game:join', this.onJoin);
    this.client.off('game:return', this.onReturn);
    this.client.off('spectate', this.onSpectate);
    this.client.off('zone', this.onZone);
    this.client.off('mode', this.onMode);
    this.client.off('blast', this.onBlast);
    this.client.off('experiment', this.onExperiment);
};

/**
 * Attach idle events
 */
GameRepository.prototype.attachIdleEvents = function()
{
    this.client.on('property', this.draw);
    this.client.on('position', this.draw);
    this.client.on('angle', this.draw);
};


/**
 * Detach idle events
 */
GameRepository.prototype.detachIdleEvents = function()
{
    this.client.off('property', this.draw);
    this.client.off('position', this.draw);
    this.client.off('angle', this.draw);
};

/**
 * Draw
 */
GameRepository.prototype.draw = function()
{
    if (!this.game.frame) {
        // Not a repaint: that would wipe the lines, and the lead-in is drawn while waiting
        this.game.drawIdle();
    }
};

/**
 * On game start
 *
 * @param {Event} e
 */
GameRepository.prototype.onGameStart = function(e)
{
    this.game.start();
    this.detachIdleEvents();
    this.emit('game:start');
};

/**
 * On game stop
 *
 * @param {Event} e
 */
GameRepository.prototype.onGameStop = function(e)
{
    this.game.stop();
    this.attachIdleEvents();
    this.emit('game:stop');
};

/**
 * On property
 *
 * @param {Event} e
 */
GameRepository.prototype.onProperty = function(e)
{
    var data   = e.detail,
        avatar = this.game.avatars.getById(data[0]);

    if (avatar) {
        avatar.set(data[1], data[2]);
    }
};

/**
 * On position
 *
 * @param {Event} e
 */
GameRepository.prototype.onPosition = function(e)
{
    var avatar = this.game.avatars.getById(e.detail[0]);

    if (avatar) {
        avatar.setPositionFromServer(
            this.compressor.decompress(e.detail[1]),
            this.compressor.decompress(e.detail[2])
        );
    }
};

/**
 * On point
 *
 * @param {Event} e
 */
GameRepository.prototype.onPoint = function(e)
{
    var avatar = this.game.avatars.getById(e.detail);

    if (avatar) {
        avatar.addPoint(avatar.x, avatar.y);
    }
};

/**
 * On angle
 *
 * @param {Event} e
 */
GameRepository.prototype.onAngle = function(e)
{
    var avatar = this.game.avatars.getById(e.detail[0]);

    if (avatar) {
        avatar.setAngle(this.compressor.decompress(e.detail[1]));
    }
};

/**
 * On die
 *
 * @param {Event} e
 */
GameRepository.prototype.onDie = function(e)
{
    var avatar = this.game.avatars.getById(e.detail[0]);

    if (avatar) {
        avatar.die();
        this.sound.play('death');
    }
};

/**
 * On bonus pop
 *
 * @param {Event} e
 */
GameRepository.prototype.onBonusPop = function(e)
{
    var bonus = new MapBonus(
        e.detail[0],
        this.compressor.decompress(e.detail[1]),
        this.compressor.decompress(e.detail[2]),
        e.detail[3]
    );

    // The Flash game puts power-ups on the field at full size, no bounce
    if (this.game.og) {
        bonus.showNow();
    }

    this.game.bonusManager.add(bonus);

    // The Flash game is silent when a power-up appears: it only sounds when one is picked up
    if (!this.game.og) {
        this.sound.play('bonus-pop');
    }
};

/**
 * On bonus clear
 *
 * @param {Event} e
 */
GameRepository.prototype.onBonusClear = function(e)
{
    var bonus = this.game.bonusManager.bonuses.getById(e.detail);

    if (bonus) {
        this.game.bonusManager.remove(bonus);
        this.sound.play('bonus-clear');
    }
};

/**
 * On bonus stack
 *
 * @param {Event} e
 */
GameRepository.prototype.onBonusStack = function(e)
{
    var avatar = this.game.avatars.getById(e.detail[0]);

    if (avatar && avatar.local) {
        avatar.bonusStack[e.detail[1]](new StackedBonus(e.detail[2], e.detail[3], e.detail[4]));
    }
};

/**
 * On round new
 *
 * @param {Event} e
 */
GameRepository.prototype.onRoundNew = function(e)
{
    this.game.newRound();
    this.emit('round:new');
};

/**
 * On round new
 *
 * @param {Event} e
 */
GameRepository.prototype.onRoundEnd = function(e)
{
    this.game.endRound();
    this.game.roundWinner = e.detail ? this.game.avatars.getById(e.detail) : null;
    this.emit('round:end');
};

/**
 * On clear
 *
 * @param {Event} e
 */
GameRepository.prototype.onClear = function(e)
{
    this.game.clearTrails();
};

/**
 * On goal moved (win by 2)
 *
 * @param {Event} e
 */
GameRepository.prototype.onMaxScore = function(e)
{
    this.game.maxScore = e.detail;
    this.emit('max-score');
};

/**
 * On borderless
 *
 * @param {Event} e
 */
GameRepository.prototype.onBorderless = function(e)
{
    this.game.setBorderless(e.detail);
    this.emit('borderless');
};

/**
 * On game end
 *
 * @param {Event} e
 */
GameRepository.prototype.onEnd = function(e)
{
    var stopped = e.detail && e.detail.stopped ? true : false,
        places  = e.detail && e.detail.places ? e.detail.places : [],
        getRank = function (avatar) {
            var index = places.indexOf(avatar.id);

            return index < 0 ? places.length : index;
        };

    // By score, unless the server knows better: who left a ranked match is last whatever their score
    this.game.sortAvatars().items.sort(function (a, b) { return getRank(a) - getRank(b); });
    this.game.end();

    if (!stopped) {
        this.sound.play('win');
    }

    this.emit('end', {stopped: stopped});
};

/**
 * On ratings after a ranked match, also for who left it (they are not in the room any more)
 *
 * @param {Event} e
 */
GameRepository.prototype.onRankedResult = function(e)
{
    for (var avatar, results = e.detail || [], i = 0; i < results.length; i++) {
        avatar = this.game ? this.game.avatars.getById(results[i].player) : null;

        if (avatar) {
            avatar.player.account      = results[i].account;
            avatar.player.ratingChange = results[i].change;
        }
    }
};

/**
 * On a new player in the game (the host let them in): they play from the next round
 *
 * @param {Event} e
 */
GameRepository.prototype.onJoin = function(e)
{
    var room   = this.parent.room,
        player = room ? room.players.getById(e.detail.avatar) : null,
        avatar;

    if (!player || this.game.avatars.getById(player.id)) { return; }

    if (player.client && player.client.id === this.client.id) {
        player.setLocal(true);

        // We were watching (every curve showed as local): now only ours is
        for (var a = this.game.avatars.items.length - 1; a >= 0; a--) {
            this.game.avatars.items[a].local = this.game.avatars.items[a].player.local ? true : false;

            if (this.game.avatars.items[a].elements.root) {
                this.game.avatars.items[a].elements.root.classList.toggle('local', this.game.avatars.items[a].local);
            }
        }

        if (this.profile && this.profile.name === player.name && this.profile.controls) {
            player.profile = true;

            for (var i = Math.min(this.profile.controls.length, player.controls.length) - 1; i >= 0; i--) {
                player.controls[i].loadMapping(this.profile.controls[i].getMapping());
            }
        }
    }

    avatar         = player.getAvatar();
    avatar.ready   = true;
    avatar.alive   = false;
    avatar.present = true;
    avatar.on('die', this.game.onDie);
    avatar.setOg(this.game.og);

    if (this.game.canvas) {
        avatar.setScale(this.game.canvas.scale);
    }

    this.game.avatars.add(avatar);
    this.emit('game:join', {avatar: avatar});
};

/**
 * On a player back in the game (after leaving or losing the connection)
 *
 * @param {Event} e
 */
GameRepository.prototype.onReturn = function(e)
{
    var avatar = this.game.avatars.getById(e.detail.avatar);

    if (avatar) {
        avatar.present = true;
        avatar.ready   = true;
        avatar.setScore(e.detail.score);
        this.emit('game:return', {avatar: avatar});
    }
};

/**
 * On leave
 *
 * @param {Event} e
 */
GameRepository.prototype.onLeave = function(e)
{
    var avatar = this.game.avatars.getById(e.detail);

    if (avatar) {
        this.game.removeAvatar(avatar);
    }
};

/**
 * On spectate
 */
GameRepository.prototype.onZone = function(e)
{
    this.game.overlay.setZone(e.detail);
};

/**
 * On game mode event
 *
 * @param {Event} e
 */
GameRepository.prototype.onMode = function(e)
{
    this.game.overlay.onMode(e.detail);

    if (e.detail.type === 'swap' && e.detail.delay === 0) {
        this.sound.play('bonus-pop');
    }
};

/**
 * On experiment event (jumps, awards)
 *
 * @param {Event} e
 */
GameRepository.prototype.onExperiment = function(e)
{
    this.game.experiments.onEvent(e.detail);
};

/**
 * On blast
 *
 * @param {Event} e
 */
GameRepository.prototype.onBlast = function(e)
{
    var radius = this.compressor.decompress(e.detail[2]);

    this.game.blast(
        this.compressor.decompress(e.detail[0]),
        this.compressor.decompress(e.detail[1]),
        radius
    );

    // Small blasts are Cheese holes: lots of them, so no boom each time
    if (radius > 3) {
        this.sound.play('death');
    }
};

/**
 * On spectate
 *
 * @param {Event} e
 */
GameRepository.prototype.onSpectate = function(e)
{
    var data = e.detail;

    var playing = this.game.avatars.match(function () { return this.local; }) ? true : false,
        avatar, i;

    this.game.maxScore = data.maxScore;

    for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
        // Watching only: every curve shows like a local one. Back in the game: only ours.
        if (!playing) {
            this.game.avatars.items[i].local = true;
        }
        this.game.avatars.items[i].ready = true;
    }

    if (data.absent) {
        for (i = data.absent.length - 1; i >= 0; i--) {
            avatar = this.game.avatars.getById(data.absent[i]);

            if (avatar) {
                avatar.destroy();
            }
        }
    }

    if (data.size && data.size !== this.game.size) {
        this.game.size = data.size;
        this.game.onResize();
    }

    if (data.inRound) {
        if (data.rendered) {
            this.game.newRound(0);
        } else {
            this.game.newRound();
        }
    } else {
        this.game.start();
    }

    this.emit('spectate', {playing: playing});
};
