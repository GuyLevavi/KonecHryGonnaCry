/**
 * Thin (Flash): your line is half as wide
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusSelfFlashThin(x, y)
{
    BonusSelf.call(this, x, y);
}

BonusSelfFlashThin.prototype = Object.create(BonusSelf.prototype);
BonusSelfFlashThin.prototype.constructor = BonusSelfFlashThin;

Achtung.powerUp(BonusSelfFlashThin, 'BonusSelfFlashThin');

/**
 * Get effects
 *
 * @return {Array}
 */
BonusSelfFlashThin.prototype.getEffects = function(avatar)
{
    return [['radius', -1]];
};
