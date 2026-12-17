/**
 * Slow (Flash): you go half as fast, with a 1.5x tighter turning circle
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusSelfFlashSlow(x, y)
{
    BonusSelf.call(this, x, y);
}

BonusSelfFlashSlow.prototype = Object.create(BonusSelf.prototype);
BonusSelfFlashSlow.prototype.constructor = BonusSelfFlashSlow;

Achtung.powerUp(BonusSelfFlashSlow, 'BonusSelfFlashSlow');

/**
 * Get effects
 *
 * @return {Array}
 */
BonusSelfFlashSlow.prototype.getEffects = function(avatar)
{
    return [['speed', -1], ['turn', -1]];
};
