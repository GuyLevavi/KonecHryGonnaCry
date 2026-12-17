/**
 * Random (Flash): gives you one of the 15 power-ups at random, as if you had picked it up
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusSelfFlashRandom(x, y)
{
    BonusSelf.call(this, x, y);
}

BonusSelfFlashRandom.prototype = Object.create(BonusSelf.prototype);
BonusSelfFlashRandom.prototype.constructor = BonusSelfFlashRandom;

Achtung.powerUp(BonusSelfFlashRandom, 'BonusSelfFlashRandom');

/**
 * The power-up classes Random picks from (filled in by RoomConfig, which knows every class)
 *
 * @type {Object}
 */
BonusSelfFlashRandom.types = {};

/**
 * Pick one of the 15 Flash power-ups, any of them, like the original
 *
 * @return {Function}
 */
BonusSelfFlashRandom.prototype.pick = function()
{
    var powerUps = Achtung.powerUps;

    return BonusSelfFlashRandom.types[powerUps[Math.floor(Math.random() * powerUps.length)].bonus];
};

/**
 * Apply the random power-up instead of itself
 *
 * @param {Avatar} avatar
 * @param {Game} game
 */
BonusSelfFlashRandom.prototype.applyTo = function(avatar, game)
{
    var BonusType = this.pick(),
        bonus     = BonusType ? new BonusType(avatar.x, avatar.y) : null;

    this.picked = bonus;

    if (bonus) {
        bonus.applyTo(avatar, game);
    }
};

/**
 * Get effects
 *
 * @return {Array}
 */
BonusSelfFlashRandom.prototype.getEffects = function()
{
    return [];
};
