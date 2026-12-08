/**
 * Hot Potato: one curve carries a ticking bomb and moves faster.
 * Get your head close to another head to pass it on. When the fuse runs out, the carrier explodes.
 *
 * Rules (room settings, on by default):
 * - potatoHunt: the carrier is pulled towards the nearest rival (a tether shows who),
 *   and each explosion makes the next fuse shorter.
 * - potatoBlast: the explosion also kills everyone caught in it.
 *
 * @param {Game} game
 */
function GameModePotato(game)
{
    GameMode.call(this, game);

    this.holder     = null;
    this.target     = null;
    this.lastHolder = null;
    this.fuse       = 0;
    this.fuseMax    = 0;
    this.cooldown   = 0;
    this.immune     = 0;
    this.delay      = 0;
    this.blasts     = 0;
}

GameModePotato.prototype = Object.create(GameMode.prototype);
GameModePotato.prototype.constructor = GameModePotato;

GameModePotato.prototype.name = 'potato';

/**
 * Fuse length (ms) with the hunt rule off
 *
 * @type {Number}
 */
GameModePotato.prototype.fuseTime = 7000;

/**
 * Hunt rule: first fuse, how much each blast takes off, and the shortest fuse (ms)
 *
 * @type {Number}
 */
GameModePotato.prototype.huntFuseStart = 6500;
GameModePotato.prototype.huntFuseStep  = 1000;
GameModePotato.prototype.huntFuseMin   = 3500;

/**
 * Shortest fuse left after a pass (ms)
 *
 * @type {Number}
 */
GameModePotato.prototype.passFuseMin = 1500;

/**
 * Head distance to pass the potato
 *
 * @type {Number}
 */
GameModePotato.prototype.passDistance = 5;

/**
 * Head distance to pass the potato with the hunt rule on
 *
 * @type {Number}
 */
GameModePotato.prototype.huntPassDistance = 7;

/**
 * Time before the potato can be passed again (ms)
 *
 * @type {Number}
 */
GameModePotato.prototype.passCooldown = 1000;

/**
 * Time the last carrier can't get the potato back (ms)
 *
 * @type {Number}
 */
GameModePotato.prototype.tagBackTime = 2000;

/**
 * Hunt pull: turn rate (rad/ms) towards the target, at a full fuse and at the end of it.
 * A curve turns at 0.0028 rad/ms, so the carrier can still fight it.
 *
 * @type {Number}
 */
GameModePotato.prototype.huntPullMin = 0.0005;
GameModePotato.prototype.huntPullMax = 0.0013;

/**
 * Extra speed for the carrier
 *
 * @type {Number}
 */
GameModePotato.prototype.boost = 6;

/**
 * Explosion radius (only trails, and the carrier)
 *
 * @type {Number}
 */
GameModePotato.prototype.blastRadius = 9;

/**
 * Explosion radius when it hits bystanders too
 *
 * @type {Number}
 */
GameModePotato.prototype.bigBlastRadius = 12;

/**
 * On new round
 */
GameModePotato.prototype.onRoundNew = function()
{
    this.setHolder(null);
    this.lastHolder = null;
    this.delay      = 0;
    this.blasts     = 0;
};

/**
 * On start: the potato appears soon after the curves start moving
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
 * Fuse for a new bomb
 *
 * @return {Number}
 */
GameModePotato.prototype.getNewFuse = function()
{
    if (!this.isRuleOn('potatoHunt')) {
        return this.fuseTime;
    }

    return Math.max(this.huntFuseMin, this.huntFuseStart - this.blasts * this.huntFuseStep);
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

    var avatar, distance, i;

    if (this.delay > 0) {
        this.delay -= step;

        if (this.delay <= 0) {
            this.give(this.getRandomAlive(), this.getNewFuse(), true);
        }

        return;
    }

    if (!this.holder) { return; }

    if (!this.holder.alive) {
        this.give(this.getRandomAlive(), this.getNewFuse(), true);
        return;
    }

    this.fuse     -= step;
    this.cooldown -= step;
    this.immune   -= step;

    if (this.fuse <= 0) {
        this.explode(score);
        return;
    }

    distance = (this.isRuleOn('potatoHunt') ? this.huntPassDistance : this.passDistance) + this.holder.radius;

    if (this.cooldown <= 0) {
        for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
            avatar = this.game.avatars.items[i];

            if (this.canReceive(avatar) && this.getDistance(avatar.x, avatar.y, this.holder.x, this.holder.y, avatar.z, this.holder.z) < distance + avatar.radius) {
                this.give(avatar, Math.max(this.fuse, this.passFuseMin));
                return;
            }
        }
    }

    if (this.isRuleOn('potatoHunt')) {
        this.hunt(step);
    }
};

/**
 * Can this avatar get the potato now?
 *
 * @param {Avatar} avatar
 *
 * @return {Boolean}
 */
GameModePotato.prototype.canReceive = function(avatar)
{
    return avatar.alive && avatar !== this.holder && !(avatar === this.lastHolder && this.immune > 0);
};

/**
 * Pull the carrier towards the nearest rival
 *
 * @param {Number} step
 */
GameModePotato.prototype.hunt = function(step)
{
    var holder = this.holder,
        target = null,
        best   = Infinity,
        avatar, distance, progress, i;

    for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.game.avatars.items[i];

        if (this.canReceive(avatar)) {
            distance = this.getDistance(avatar.x, avatar.y, holder.x, holder.y, avatar.z, holder.z);

            if (distance < best) {
                best   = distance;
                target = avatar;
            }
        }
    }

    if (target !== this.target) {
        this.target = target;
        this.emitState();
    }

    if (!target) { return; }

    progress = this.fuseMax > 0 ? 1 - Math.max(0, this.fuse) / this.fuseMax : 0;

    this.steerTowards(holder, target.x, target.y, (this.huntPullMin + (this.huntPullMax - this.huntPullMin) * progress) * step, target.z);
};

/**
 * The fuse ran out
 *
 * @param {Number} score
 */
GameModePotato.prototype.explode = function(score)
{
    var holder = this.holder,
        big    = this.isRuleOn('potatoBlast'),
        radius = big ? this.bigBlastRadius : this.blastRadius,
        avatar, i;

    this.setHolder(null);
    this.lastHolder = null;
    this.blasts++;
    this.game.blast(holder.x, holder.y, radius, holder.z);
    this.game.kill(holder, null, score, 'potato');

    if (big) {
        for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
            avatar = this.game.avatars.items[i];

            if (avatar.alive && this.getDistance(avatar.x, avatar.y, holder.x, holder.y, avatar.z, holder.z) < radius + avatar.radius) {
                this.game.kill(avatar, this.blame(holder), score, 'blast');
            }
        }
    }

    this.delay = 1500;
};

/**
 * Give the potato to an avatar, if at least two are alive
 *
 * @param {Avatar} avatar
 * @param {Number} fuse
 * @param {Boolean} fresh A new bomb, not a pass
 */
GameModePotato.prototype.give = function(avatar, fuse, fresh)
{
    if (!avatar || this.game.getAliveAvatars().count() < 2) {
        this.setHolder(null);
        return;
    }

    if (this.holder && this.holder.alive) {
        this.lastHolder = this.holder;
        this.immune     = this.tagBackTime;
    }

    this.fuse     = fuse;
    this.cooldown = this.passCooldown;

    if (fresh) {
        this.fuseMax = fuse;
    }

    this.target = null;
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
    } else {
        this.target = null;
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
        target: this.holder && this.target ? this.target.id : null,
        fuse: this.holder ? Math.round(this.fuse) : 0
    };
};

/**
 * Clean up
 */
GameModePotato.prototype.destroy = function()
{
    this.holder     = null;
    this.target     = null;
    this.lastHolder = null;
    GameMode.prototype.destroy.call(this);
};
