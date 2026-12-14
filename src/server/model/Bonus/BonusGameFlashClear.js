/**
 * Clear (Flash): wipes every line off the field
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusGameFlashClear(x, y)
{
    BonusGameClear.call(this, x, y);
}

BonusGameFlashClear.prototype = Object.create(BonusGameClear.prototype);
BonusGameFlashClear.prototype.constructor = BonusGameFlashClear;

Achtung.powerUp(BonusGameFlashClear, 'BonusGameFlashClear');
