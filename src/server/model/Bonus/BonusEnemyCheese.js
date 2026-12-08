/**
 * Cheese: punches holes all over your opponents' trails (Swiss cheese!)
 *
 * The holes pop one after the other over about a second, each one big
 * enough to drive through.
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusEnemyCheese(x, y, z)
{
    BonusEnemy.call(this, x, y, z);
}

BonusEnemyCheese.prototype = Object.create(BonusEnemy.prototype);
BonusEnemyCheese.prototype.constructor = BonusEnemyCheese;

/**
 * Duration
 *
 * @type {Number}
 */
BonusEnemyCheese.prototype.duration = 0;

/**
 * Hole radius
 *
 * @type {Number}
 */
BonusEnemyCheese.prototype.holeRadius = 2;

/**
 * Trail bodies per hole
 *
 * @type {Number}
 */
BonusEnemyCheese.prototype.bodiesPerHole = 20;

/**
 * Fewest and most holes
 *
 * @type {Number}
 */
BonusEnemyCheese.prototype.minHoles = 8;
BonusEnemyCheese.prototype.maxHoles = 30;

/**
 * Time over which the holes pop (ms)
 *
 * @type {Number}
 */
BonusEnemyCheese.prototype.spread = 900;

/**
 * Apply to
 *
 * @param {Avatar} avatar
 * @param {Game} game
 */
BonusEnemyCheese.prototype.applyTo = function(avatar, game)
{
    this.game    = game;
    this.catcher = avatar;
    BonusEnemy.prototype.applyTo.call(this, avatar, game);
};

/**
 * Pick the hole positions on the opponents' trails
 *
 * @return {Array}
 */
BonusEnemyCheese.prototype.getHoles = function()
{
    var world   = this.game.world,
        catcher = this.catcher,
        seen    = {},
        bodies  = [],
        holes   = [],
        island, body, count, i, j, index;

    for (i = world.islands.items.length - 1; i >= 0; i--) {
        island = world.islands.items[i];

        for (j = island.bodies.items.length - 1; j >= 0; j--) {
            body = island.bodies.items[j];

            if (!seen[body.id] && (body instanceof AvatarBody) && body.data !== catcher) {
                seen[body.id] = true;
                bodies.push(body);
            }
        }
    }

    if (!bodies.length) { return holes; }

    count = Math.max(this.minHoles, Math.min(this.maxHoles, Math.round(bodies.length / this.bodiesPerHole)));
    count = Math.min(count, bodies.length);

    for (i = 0; i < count; i++) {
        index = Math.floor(Math.random() * bodies.length);
        body  = bodies.splice(index, 1)[0];
        holes.push([body.x, body.y, body.z || 0]);
    }

    return holes;
};

/**
 * On
 */
BonusEnemyCheese.prototype.on = function()
{
    if (!this.game) { return; }

    var game   = this.game,
        radius = this.holeRadius,
        holes  = this.getHoles(),
        delay  = holes.length > 1 ? this.spread / (holes.length - 1) : 0,
        punch  = function (hole) {
            return function () {
                if (game.started && game.inRound) {
                    game.blast(hole[0], hole[1], radius, hole[2]);
                }
            };
        };

    for (var i = 0; i < holes.length; i++) {
        if (i === 0) {
            punch(holes[i])();
        } else {
            setTimeout(punch(holes[i]), Math.round(i * delay));
        }
    }

    this.game    = null;
    this.catcher = null;
};

/**
 * Off
 */
BonusEnemyCheese.prototype.off = function() {};

/**
 * Get effects
 *
 * @return {Array}
 */
BonusEnemyCheese.prototype.getEffects = function()
{
    return [];
};
