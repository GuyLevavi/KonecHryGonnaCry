/**
 * Open borders (Flash): every curve goes through the walls and comes out on the other side
 *
 * @param {Number} x
 * @param {Number} y
 */
function BonusGameFlashBorderless(x, y)
{
    BonusGameBorderless.call(this, x, y);
}

BonusGameFlashBorderless.prototype = Object.create(BonusGameBorderless.prototype);
BonusGameFlashBorderless.prototype.constructor = BonusGameFlashBorderless;

Achtung.powerUp(BonusGameFlashBorderless, 'BonusGameFlashBorderless');
