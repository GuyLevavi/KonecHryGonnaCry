/**
 * Godzilla Bonus
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusSelfGodzilla(x, y, z)
{
    BonusSelf.call(this, x, y, z);
}

BonusSelfGodzilla.prototype = Object.create(BonusSelf.prototype);
BonusSelfGodzilla.prototype.constructor = BonusSelfGodzilla;

/**
 * Get effects
 *
 * @param {Avatar} avatar
 *
 * @return {Array}
 */
BonusSelfGodzilla.prototype.getEffects = function(avatar)
{
    return [
        ['invincible', true],
        ['printing', 100],
        ['radius', 10],
        ['velocity', 6]
    ];
};
