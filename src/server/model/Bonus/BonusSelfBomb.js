/**
 * Bomb: blows up every trail around you
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusSelfBomb(x, y, z)
{
    BonusSelf.call(this, x, y, z);
}

BonusSelfBomb.prototype = Object.create(BonusSelf.prototype);
BonusSelfBomb.prototype.constructor = BonusSelfBomb;

/**
 * Duration
 *
 * @type {Number}
 */
BonusSelfBomb.prototype.duration = 0;

/**
 * Blast radius
 *
 * @type {Number}
 */
BonusSelfBomb.prototype.blastRadius = 12;

/**
 * Probability
 *
 * @type {Number}
 */
BonusSelfBomb.prototype.probability = 0.9;

/**
 * Apply to
 *
 * @param {Avatar} avatar
 * @param {Game} game
 */
BonusSelfBomb.prototype.applyTo = function(avatar, game)
{
    this.game = game;
    BonusSelf.prototype.applyTo.call(this, avatar, game);
};

/**
 * On
 */
BonusSelfBomb.prototype.on = function()
{
    if (this.target && this.game) {
        this.game.blast(this.target.x, this.target.y, this.blastRadius, this.target.z);
    }

    this.game = null;
};

/**
 * Off
 */
BonusSelfBomb.prototype.off = function() {};

/**
 * Get effects
 *
 * @return {Array}
 */
BonusSelfBomb.prototype.getEffects = function()
{
    return [];
};
