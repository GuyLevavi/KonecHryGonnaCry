/**
 * Game
 *
 * @param {Room} room
 */
function Game(room)
{
    BaseGame.call(this, room);

    this.world        = new World(this.size);
    this.deaths       = new Collection([], 'id');
    this.controller   = new GameController(this);
    this.bonusStack   = new GameBonusStack(this);
    this.roundWinner  = null;
    this.gameWinner   = null;
    this.deathInFrame = false;
    this.zone         = null;
    this.mode         = GameMode.create(this, room.config.getMode());
    this.experiments  = new ExperimentManager(this, room.config.getActiveExperiments());

    this.onPoint = this.onPoint.bind(this);

    var avatar, i;

    for (i = this.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.avatars.items[i];
        avatar.clear();
        avatar.printManager.holeFactor = room.config.getHoleSizeFactor();
        avatar.on('point', this.onPoint);
    }
}

Game.prototype = Object.create(BaseGame.prototype);
Game.prototype.constructor = Game;

/**
 * Update
 *
 * @param {Number} step
 */
Game.prototype.update = function(step)
{
    var score = this.deaths.count(),
        avatar, border, borderless, i, borderX, borderY, borderAxis, position, killer;

    this.deathInFrame = false;

    for (i = this.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.avatars.items[i];
        dead   = false;

        if (avatar.alive) {
            avatar.update(step);

            if (avatar.graceTime > 0) {
                avatar.graceTime -= step;
            }

            borderless = this.borderless || avatar.borderless;
            border     = this.world.getBoundIntersect(avatar.body, borderless ? 0 : avatar.radius);

            if (border) {
                if (borderless) {
                    position = this.world.getOposite(border[0], border[1]);
                    avatar.setPosition(position[0], position[1]);
                } else {
                    this.kill(avatar, null, score);
                }
            } else {
                if (!avatar.invincible && !(avatar.graceTime > 0)) {
                    killer = this.world.getBody(avatar.body);

                    if (killer) {
                        this.kill(avatar, killer, score, killer.killReason);
                    }
                }
            }

            if (avatar.alive) {
                avatar.printManager.test();
                this.bonusManager.testCatch(avatar);
            }
        }
    }

    this.mode.update(step, score);
    this.experiments.update(step);

    if (this.zone) {
        this.updateZone(step, score);
    }

    if (this.deathInFrame) {
        this.checkRoundEnd();
    }
};

/**
 * Move the zone and hurt the curves outside of it
 *
 * @param {Number} step
 * @param {Number} score
 */
Game.prototype.updateZone = function(step, score)
{
    var avatar, i;

    this.zone.update(step);

    if (this.zone.done) {
        this.setZone(null);
        return;
    }

    for (i = this.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.avatars.items[i];

        if (!avatar.alive) { continue; }

        if (this.zone.contains(avatar.x, avatar.y)) {
            avatar.stormTime = 0;
        } else {
            avatar.stormTime += step;

            if (avatar.stormTime >= this.zone.grace) {
                this.kill(avatar, null, score, 'storm');
            }
        }
    }
};

/**
 * Set the zone (or remove it with null)
 *
 * @param {Zone|null} zone
 */
Game.prototype.setZone = function(zone)
{
    if (!zone && !this.zone) { return; }

    this.zone = zone;

    for (var i = this.avatars.items.length - 1; i >= 0; i--) {
        this.avatars.items[i].stormTime = 0;
    }

    this.emit('zone', zone ? zone.serialize() : null);
};

/**
 * Blow up every trail around a point
 *
 * @param {Number} x
 * @param {Number} y
 * @param {Number} radius
 */
Game.prototype.blast = function(x, y, radius)
{
    this.world.removeBodiesInCircle(x, y, radius);
    this.emit('blast', [x, y, radius]);
};

/**
 * Is this position fine for a spawn or a bonus?
 *
 * @param {Number} x
 * @param {Number} y
 * @param {Number} margin
 *
 * @return {Boolean}
 */
Game.prototype.isPositionAllowed = function(x, y, margin)
{
    if (this.zone && !this.zone.contains(x, y, margin)) {
        return false;
    }

    return this.mode.isPositionAllowed(x, y, margin);
};

/**
 * Kill an avatar
 *
 * @param {Avatar} avatar
 * @param {Body|null} killer
 * @param {Number} score
 */
Game.prototype.kill = function(avatar, killer, score, reason) {
    var credit = this.mode.creditKill(avatar, killer, reason || null);

    if (credit) {
        killer = credit.killer;
        reason = credit.reason;
    }

    avatar.die(killer, reason);
    this.deaths.add(avatar);
    this.deathInFrame = true;
    this.rewardSurvivors();

    if (this.experiments) {
        this.experiments.onKill(avatar, killer && killer.data instanceof Avatar ? killer.data : null, reason || (killer ? killer.killReason : null) || null);
    }
    this.mode.onDeath(avatar, 0, reason || null);
};

/**
 * Achtung scoring: every death gives +1 right away to every curve still alive.
 * Over a round this adds up to the same totals as before (the k-th curve to die has k points,
 * the winner has one per opponent), but everyone sees their points the moment they earn them.
 */
Game.prototype.rewardSurvivors = function()
{
    for (var avatar, i = this.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.avatars.items[i];

        if (avatar.alive && avatar.present) {
            avatar.addScore(1);
        }
    }
};

/**
 * Remove a avatar from the game
 *
 * @param {Avatar} avatar
 */
Game.prototype.removeAvatar = function(avatar)
{
    BaseGame.prototype.removeAvatar.call(this, avatar);
    this.emit('player:leave', {player: avatar.player});
    this.checkRoundEnd();
};

/**
 * On avatar add point
 *
 * @param {Object} data
 */
Game.prototype.onPoint = function(data)
{
    if (this.started && this.world.active) {
        this.world.addBody(new AvatarBody(data.x, data.y, data.avatar));
    }
};

/**
 * Is done
 *
 * @return {Boolean}
 */
Game.prototype.isWon = function()
{
    var present = this.getPresentAvatars().count(),
        forced  = this.mode.isWon();

    if (forced !== null) { return forced; }

    if (present <= 0) { return true; }
    if (this.avatars.count() > 1 && present <= 1) { return true; }

    var players = this.sortAvatars(this.getPresentAvatars()),
        leader  = players.items[0],
        second  = players.items[1];

    if (!leader || leader.score < this.maxScore) {
        return null;
    }

    // Achtung: you have to win by 2. While someone is within a point, the goal moves up.
    if (second && second.score > leader.score - this.winLead) {
        this.setMaxScore(leader.score + 1);
        return null;
    }

    return leader;
};

/**
 * Lead needed to win once the goal is reached
 *
 * @type {Number}
 */
Game.prototype.winLead = 2;

/**
 * Move the goal (Achtung's "win by 2")
 *
 * @param {Number} maxScore
 */
Game.prototype.setMaxScore = function(maxScore)
{
    if (this.maxScore !== maxScore) {
        this.maxScore = maxScore;
        this.emit('max-score', maxScore);
    }
};

/**
 * Check if the round should end
 */
Game.prototype.checkRoundEnd = function()
{
    if (!this.inRound) {
        return;
    }

    var alive = false;

    if (this.mode.isRoundHeld()) {
        return;
    }

    for (var i = this.avatars.items.length - 1; i >= 0; i--) {
        if (this.avatars.items[i].alive) {
            if (!alive) {
                alive = true;
            } else {
                return;
            }
        }
    }

    this.endRound();
};

/**
 * Resolve scores
 */
Game.prototype.resolveScores = function()
{
    var winner;

    if (this.avatars.count() === 1) {
        winner = this.avatars.getFirst();
    } else {
        winner = this.avatars.match(function () { return this.alive; });
    }

    if (winner) {
        // Survivors already got +1 per death; a solo game still scores its round
        if (this.avatars.count() === 1) {
            winner.addScore(1);
        }
        this.roundWinner = winner;
    }

    for (var i = this.avatars.items.length - 1; i >= 0; i--) {
        this.avatars.items[i].resolveScore();
    }
};

/**
 * Clear trails
 */
Game.prototype.clearTrails = function()
{
    this.world.clear();
    this.world.activate();
    this.emit('clear', {game: this});
};

/**
 * Update size
 */
Game.prototype.setSize = function()
{
    BaseGame.prototype.setSize.call(this);

    this.world.clear();
    this.world = new World(this.size);

    this.bonusManager.setSize();
};

/**
 * Check end of round
 */
Game.prototype.onRoundEnd = function()
{
    this.resolveScores();
    this.emit('round:end', {winner: this.roundWinner});
};

/**
 * New round
 */
Game.prototype.onRoundNew = function()
{
    this.emit('round:new', {game: this});
    BaseGame.prototype.onRoundNew.call(this);

    var avatar, position, i;

    this.roundWinner = null;
    this.world.clear();
    this.deaths.clear();
    this.bonusStack.clear();
    this.setZone(null);
    this.mode.onRoundNew();
    this.experiments.onRoundNew();

    for (i = this.avatars.items.length - 1; i >= 0; i--) {
        this.avatars.items[i].spawned = false;
    }

    for (i = this.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.avatars.items[i];
        if (avatar.present) {
            position = this.getSpawnPosition(avatar.radius);
            avatar.setPosition(position[0], position[1]);
            avatar.setAngle(this.getSpawnDirection(avatar.x, avatar.y));
            avatar.spawned = true;
        } else {
            this.deaths.add(avatar);
        }
    }
};

/**
 * Find a spawn position the mode is happy with (gives up after a while)
 *
 * @param {Number} radius
 *
 * @return {Array}
 */
Game.prototype.getSpawnPosition = function(radius)
{
    // Achtung: anywhere at least two turning circles (70 px) from every wall
    var border   = Math.max(0, Math.min(Achtung.toUnits(Achtung.spawnMargin) - radius, this.size / 3)) / this.size,
        position = this.world.getRandomPosition(radius, border);

    for (var tries = 0; tries < 200 && !this.isPositionAllowed(position[0], position[1], radius); tries++) {
        position = this.world.getRandomPosition(radius, border);
    }

    return position;
};

/**
 * Spawn direction: away from the walls, and in the black hole mode not straight into it
 *
 * @param {Number} x
 * @param {Number} y
 *
 * @return {Number}
 */
Game.prototype.getSpawnDirection = function(x, y)
{
    if (this.room.config.getMode() === 'classic') {
        // Achtung: any direction, walls included (they are at least 70 px away)
        return Math.random() * Math.PI * 2;
    }

    var margin = this.size > 160 ? 20 / this.size : this.spawnAngleMargin;

    return this.world.getRandomDirection(x, y, Math.min(this.spawnAngleMargin, margin));
};

/**
 * On start
 */
Game.prototype.onStart = function()
{
    this.emit('game:start', {game: this});

    this.mode.onStart();
    this.experiments.onStart();

    this.world.activate();

    // Achtung: the curves draw their line from the very first step
    for (var i = this.avatars.items.length - 1; i >= 0; i--) {
        if (this.avatars.items[i].alive) {
            this.avatars.items[i].printManager.start();
        }
    }

    BaseGame.prototype.onStart.call(this);
};

/**
 * On stop
 */
Game.prototype.onStop = function()
{
    this.emit('game:stop', {game: this});

    this.mode.onStop();
    this.experiments.onStop();

    BaseGame.prototype.onStop.call(this);

    var won = this.isWon();

    if (won) {
        if (won instanceof Avatar) {
            this.gameWinner = won;
        }
        this.end();
    } else {
        this.newRound();
    }
};

/**
 * Set borderless
 *
 * @param {Boolean} borderless
 */
Game.prototype.setBorderless = function(borderless)
{
    if (this.borderless !== borderless) {
        BaseGame.prototype.setBorderless.call(this, borderless);
        this.emit('borderless', this.borderless);
    }
};

/**
 * FIN DU GAME
 */
Game.prototype.end = function()
{
    if (this.started && this.experiments) {
        this.experiments.onEnd();
    }

    if (BaseGame.prototype.end.call(this)) {
        this.avatars.clear();
        this.world.clear();
        this.zone = null;
        this.mode.destroy();
        this.experiments.destroy();

        delete this.world;
        delete this.avatars;
        delete this.deaths;
        delete this.bonusManager;
        delete this.controller;
    }
};
