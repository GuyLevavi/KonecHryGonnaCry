/**
 * Hot Potato: one curve carries a ticking bomb and moves faster.
 * Get your head close to another head to pass it on. When the fuse runs out, the carrier explodes.
 *
 * @param {Game} game
 */
function GameModePotato(game)
{
    GameMode.call(this, game);

    this.holder   = null;
    this.fuse     = 0;
    this.cooldown = 0;
    this.delay    = 0;
}

GameModePotato.prototype = Object.create(GameMode.prototype);
GameModePotato.prototype.constructor = GameModePotato;

GameModePotato.prototype.name = 'potato';

/**
 * Fuse length (ms)
 *
 * @type {Number}
 */
GameModePotato.prototype.fuseTime = 7000;

/**
 * Head distance to pass the potato
 *
 * @type {Number}
 */
GameModePotato.prototype.passDistance = 5;

/**
 * Time before the potato can be passed again (ms)
 *
 * @type {Number}
 */
GameModePotato.prototype.passCooldown = 1000;

/**
 * Extra speed for the carrier
 *
 * @type {Number}
 */
GameModePotato.prototype.boost = 6;

/**
 * Explosion radius
 *
 * @type {Number}
 */
GameModePotato.prototype.blastRadius = 9;

/**
 * On new round
 */
GameModePotato.prototype.onRoundNew = function()
{
    this.setHolder(null);
    this.delay = 0;
};

/**
 * On start: the potato appears when trails start printing
 */
GameModePotato.prototype.onStart = function()
{
    this.delay = 1500;
};

/**
 * On stop
 */
GameModePotato.prototype.onStop = function()
{
    this.setHolder(null);
};

/**
 * Update
 *
 * @param {Number} step
 * @param {Number} score
 */
GameModePotato.prototype.update = function(step, score)
{
    if (!this.game.inRound) { return; }

    var holder, avatar, i;

    if (this.delay > 0) {
        this.delay -= step;

        if (this.delay <= 0) {
            this.give(this.getRandomAlive(), this.fuseTime);
        }

        return;
    }

    if (!this.holder) { return; }

    if (!this.holder.alive) {
        this.give(this.getRandomAlive(), this.fuseTime);
        return;
    }

    this.fuse     -= step;
    this.cooldown -= step;

    if (this.fuse <= 0) {
        holder = this.holder;
        this.setHolder(null);
        this.game.blast(holder.x, holder.y, this.blastRadius, holder.z);
        this.game.kill(holder, null, score, 'potato');
        this.delay = 1500;
        return;
    }

    if (this.cooldown <= 0) {
        for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
            avatar = this.game.avatars.items[i];

            if (avatar.alive && avatar !== this.holder && this.getDistance(avatar.x, avatar.y, this.holder.x, this.holder.y, avatar.z, this.holder.z) < this.passDistance + avatar.radius + this.holder.radius) {
                this.give(avatar, Math.max(this.fuse, 3000));
                return;
            }
        }
    }
};

/**
 * Give the potato to an avatar, if at least two are alive
 *
 * @param {Avatar} avatar
 * @param {Number} fuse
 */
GameModePotato.prototype.give = function(avatar, fuse)
{
    if (!avatar || this.game.getAliveAvatars().count() < 2) {
        this.setHolder(null);
        return;
    }

    this.fuse     = fuse;
    this.cooldown = this.passCooldown;
    this.setHolder(avatar);
};

/**
 * Set the carrier
 *
 * @param {Avatar|null} avatar
 */
GameModePotato.prototype.setHolder = function(avatar)
{
    if (this.holder === avatar) { return; }

    if (this.holder) {
        this.holder.potatoBoost = 0;
        this.holder.setVelocity(this.holder.velocity - this.boost);
    }

    this.holder = avatar;

    if (this.holder) {
        this.holder.potatoBoost = this.boost;
        this.holder.setVelocity(this.holder.velocity + this.boost);
    }

    this.emitState();
};

/**
 * State
 *
 * @return {Object}
 */
GameModePotato.prototype.getState = function()
{
    return {
        type: 'potato',
        holder: this.holder ? this.holder.id : null,
        fuse: this.holder ? Math.round(this.fuse) : 0
    };
};

/**
 * Clean up
 */
GameModePotato.prototype.destroy = function()
{
    this.holder = null;
    GameMode.prototype.destroy.call(this);
};
