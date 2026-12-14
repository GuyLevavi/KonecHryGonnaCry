/**
 * Fast (Flash): you go twice as fast, with a 1.5x wider turning circle
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusSelfFlashFast(x, y)
{
    BonusSelf.call(this, x, y);
}

BonusSelfFlashFast.prototype = Object.create(BonusSelf.prototype);
BonusSelfFlashFast.prototype.constructor = BonusSelfFlashFast;

Achtung.powerUp(BonusSelfFlashFast, 'BonusSelfFlashFast');

/**
 * Get effects
 *
 * @return {Array}
 */
BonusSelfFlashFast.prototype.getEffects = function(avatar)
{
    return [['speed', 1], ['turn', 1]];
};
