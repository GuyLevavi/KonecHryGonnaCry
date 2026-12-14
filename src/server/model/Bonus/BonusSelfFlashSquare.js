/**
 * Square (Flash): you turn in 90 degree steps, one per key press
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusSelfFlashSquare(x, y)
{
    BonusSelf.call(this, x, y);
}

BonusSelfFlashSquare.prototype = Object.create(BonusSelf.prototype);
BonusSelfFlashSquare.prototype.constructor = BonusSelfFlashSquare;

Achtung.powerUp(BonusSelfFlashSquare, 'BonusSelfFlashSquare');

/**
 * Get effects
 *
 * @return {Array}
 */
BonusSelfFlashSquare.prototype.getEffects = function(avatar)
{
    return [['directionInLoop', false]];
};
