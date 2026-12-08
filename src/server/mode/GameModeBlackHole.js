/**
 * Black Hole: a growing hole in the middle of the map pulls every curve towards it
 * and swallows everything it touches.
 *
 * @param {Game} game
 */
function GameModeBlackHole(game)
{
    GameMode.call(this, game);

    this.x      = 0;
    this.y      = 0;
    this.z      = 0;
    this.radius = this.startRadius;
    this.eatTimer  = 0;
    this.syncTimer = 0;
}

GameModeBlackHole.prototype = Object.create(GameMode.prototype);
GameModeBlackHole.prototype.constructor = GameModeBlackHole;

GameModeBlackHole.prototype.name = 'blackhole';

/**
 * Starting radius of the hole
 *
 * @type {Number}
 */
GameModeBlackHole.prototype.startRadius = 2.5;

/**
 * Largest radius of the hole
 *
 * @type {Number}
 */
GameModeBlackHole.prototype.maxRadius = 14;

/**
 * Growth per millisecond
 *
 * @type {Number}
 */
GameModeBlackHole.prototype.growth = 1 / 9000;

/**
 * Pull strength: turn rate (rad/ms) at a distance of 1
 *
 * @type {Number}
 */
GameModeBlackHole.prototype.pull = 0.014;

/**
 * Keep spawns this far from the hole
 *
 * @type {Number}
 */
GameModeBlackHole.prototype.safeDistance = 30;

/**
 * On new round
 */
GameModeBlackHole.prototype.onRoundNew = function()
{
    var center = this.getCenter();

    this.x         = center[0];
    this.y         = center[1];
    this.z         = center[2];
    this.radius    = this.startRadius;
    this.eatTimer  = 0;
    this.syncTimer = 0;
    this.emitState();
};

/**
 * Update
 *
 * @param {Number} step
 * @param {Number} score
 */
GameModeBlackHole.prototype.update = function(step, score)
{
    if (!this.game.inRound) { return; }

    var avatar, dx, dy, distance, diff, turn, i;

    this.radius = Math.min(this.maxRadius, this.radius + this.growth * step);

    for (i = this.game.avatars.items.length - 1; i >= 0; i--) {
        avatar = this.game.avatars.items[i];

        if (!avatar.alive) { continue; }

        dx       = this.x - avatar.x;
        dy       = this.y - avatar.y;
        distance = this.getDistance(this.x, this.y, avatar.x, avatar.y, this.z, avatar.z);

        if (distance < this.radius + avatar.radius) {
            this.game.kill(avatar, null, score, 'hole');
            continue;
        }

        if (this.game.planet) {
            diff = this.game.planet.getBearing([avatar.x, avatar.y, avatar.z], avatar.heading, [this.x, this.y, this.z]);
        } else {
            diff = Math.atan2(dy, dx) - avatar.angle;
            diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        }
        turn = this.pull * step / Math.max(distance, 8);

        avatar.setAngle(avatar.angle + (diff > 0 ? 1 : -1) * Math.min(Math.abs(diff), turn));
    }

    this.eatTimer += step;

    if (this.eatTimer > 250) {
        this.eatTimer = 0;
        this.game.world.removeBodiesInCircle(this.x, this.y, this.radius, this.z);
    }

    this.syncTimer += step;

    if (this.syncTimer > 2000) {
        this.syncTimer = 0;
        this.emitState();
    }
};

/**
 * Spawns stay away from the hole
 */
GameModeBlackHole.prototype.isPositionAllowed = function(x, y, margin, z)
{
    var center = this.game.planet ? [this.x, this.y, this.z] : this.getCenter();

    return this.getDistance(x, y, center[0], center[1], z, center[2]) > this.safeDistance + margin;
};

/**
 * Where the hole sits: the middle of a flat map, the "north pole" of a planet
 *
 * @return {Array}
 */
GameModeBlackHole.prototype.getCenter = function()
{
    if (this.game.planet) {
        return [0, this.game.planet.radius, 0];
    }

    return [this.game.size / 2, this.game.size / 2, 0];
};

/**
 * State
 *
 * @return {Object}
 */
GameModeBlackHole.prototype.getState = function()
{
    return {
        type: 'hole',
        x: this.x,
        y: this.y,
        z: this.z,
        radius: Math.round(this.radius * 100) / 100,
        growth: this.game.inRound && this.game.frame ? this.growth : 0,
        maxRadius: this.maxRadius
    };
};
